import { encodeArticlePhoto } from '../storage/index.ts';
import { readGalleryObject, contentTypeForFile } from '../storage/object.ts';
import { getGalleryItemForAdmin } from './gallery.ts';
import { UPLOAD_LIMITS } from '#lib/upload/limits.ts';
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
	sitePage,
	sitePageBlock,
	sitePageBlockTranslation,
	sitePageTranslation
} from '../db/app.schema.ts';
import { locales, type Locale } from '#lib/i18n/index.ts';
import { getSitePageDefinition, sitePageRegistry } from '#lib/site-pages.ts';
import {
	isSitePageBlockType,
	localizedSitePageFields,
	type SitePageFormValues
} from '#lib/schemas/site-page.ts';
import { mergeSitePageBlockTranslation, mergeSitePageTranslation } from '#lib/site-page-merge.ts';
import type {
	SitePageAdmin,
	SitePageBlockAdmin,
	SitePageBlockTranslation,
	SitePageBlockView,
	SitePageDataAdmin,
	SitePageMeta,
	SitePageTranslation,
	SitePageView
} from '#lib/types/site-page.ts';
import { ConflictError, NotFoundError, ValidationError } from '../errors.ts';

import {
	archivePrefix,
	historyDraft,
	historyWhere,
	lockHistory,
	copyHistory
} from '../db/history.ts';

async function editablePage(slug: string): Promise<SitePageRow> {
	if (slug === 'sejarah') {
		const revision = await findSitePage(historyDraft);
		if (revision?.status === 'draft') return revision;
	}
	return ensureSitePage(slug);
}

const emptyPageTranslation: SitePageTranslation = {
	eyebrow: '',
	title: '',
	description: '',
	verificationNote: ''
};

const emptyBlockTranslation: SitePageBlockTranslation = {
	heading: '',
	body: ''
};

async function findSitePage(slug: string) {
	return db.query.sitePage.findFirst({
		where: eq(sitePage.slug, slug),
		with: {
			translations: true,
			blocks: {
				columns: { imageBase64: false },
				with: { translations: true },
				orderBy: [asc(sitePageBlock.sortOrder), asc(sitePageBlock.createdAt)]
			}
		}
	});
}

type SitePageRow = NonNullable<Awaited<ReturnType<typeof findSitePage>>>;

function translationFor(row: SitePageRow, locale: Locale): SitePageTranslation {
	const translation = row.translations.find((item) => item.locale === locale);
	if (!translation) return { ...emptyPageTranslation };

	return {
		eyebrow: translation.eyebrow,
		title: translation.title,
		description: translation.description,
		verificationNote: translation.verificationNote
	};
}

function blockTranslationFor(
	block: SitePageRow['blocks'][number],
	locale: Locale
): SitePageBlockTranslation {
	const translation = block.translations.find((item) => item.locale === locale);
	if (!translation) return { ...emptyBlockTranslation };

	return {
		heading: translation.heading,
		body: translation.body
	};
}

function toAdminView(row: SitePageRow): SitePageAdmin {
	const blocks: SitePageBlockAdmin[] = row.blocks.map((block) => ({
		id: block.id,
		type: isSitePageBlockType(block.type) ? block.type : 'section',
		sortOrder: block.sortOrder,
		translations: {
			id: blockTranslationFor(block, 'id'),
			en: blockTranslationFor(block, 'en')
		}
	}));

	return {
		id: row.id,
		hasPublishedVersion: row.slug === historyDraft,
		slug: row.slug === historyDraft ? 'sejarah' : row.slug,
		status: row.status,
		updatedAt: row.updatedAt.toISOString(),
		translations: {
			id: translationFor(row, 'id'),
			en: translationFor(row, 'en')
		},
		blocks
	};
}

async function requireSitePage(slug: string): Promise<SitePageRow> {
	const page = await findSitePage(slug);

	if (!page) {
		throw new Error(`Halaman ${slug} tidak ditemukan.`);
	}

	return page;
}

async function ensureSitePage(slug: string): Promise<SitePageRow> {
	const definition = getSitePageDefinition(slug);

	if (!definition) {
		throw new NotFoundError('Halaman tidak ditemukan.');
	}

	let page = await findSitePage(slug);

	if (!page) {
		await db
			.insert(sitePage)
			.values({
				slug: definition.slug,
				status: 'draft',
				sortOrder: definition.sortOrder
			})
			.onConflictDoNothing({ target: sitePage.slug });
		page = await requireSitePage(slug);
	}

	const existingLocales = new Set(page.translations.map((item) => item.locale));
	const missingLocales = locales.filter((locale) => !existingLocales.has(locale));

	if (missingLocales.length > 0) {
		const pageId = page.id;
		await db
			.insert(sitePageTranslation)
			.values(missingLocales.map((locale) => ({ pageId, locale })))
			.onConflictDoNothing();
		page = await requireSitePage(slug);
	}

	return page;
}

export async function listSitePagesForAdmin(): Promise<SitePageAdmin[]> {
	for (const definition of sitePageRegistry) {
		await ensureSitePage(definition.slug);
	}

	const pages = await db.query.sitePage.findMany({
		where: inArray(sitePage.slug, [...sitePageRegistry.map((def) => def.slug), historyDraft]),
		with: {
			translations: true,
			blocks: {
				columns: { imageBase64: false },
				with: { translations: true },
				orderBy: [asc(sitePageBlock.sortOrder), asc(sitePageBlock.createdAt)]
			}
		},
		orderBy: [asc(sitePage.sortOrder), asc(sitePage.slug)]
	});

	const revision = pages.find((page) => page.slug === historyDraft && page.status === 'draft');
	return pages
		.filter((page) => page.slug !== historyDraft)
		.map((page) => toAdminView(page.slug === 'sejarah' && revision ? revision : page));
}

export async function getOrCreateSitePage(slug: string): Promise<SitePageAdmin> {
	return toAdminView(await editablePage(slug));
}

export async function saveSitePage(
	slug: string,
	input: SitePageFormValues,
	pageId: string,
	uploads: ReadonlyMap<number, File> = new Map(),
	version?: string
): Promise<SitePageAdmin> {
	const current = await editablePage(slug);
	if (current.id !== pageId || (version && version !== current.updatedAt.toISOString()))
		throw new ConflictError('Versi halaman berubah. Muat ulang sebelum menyimpan.');
	if (uploads.size !== input.blocks.filter((block) => block.upload).length)
		throw new ValidationError('Jumlah berkas gambar tidak sesuai dengan artikel.');
	const existingPhotos = new Set(
		current.blocks.filter((block) => block.type === 'photo').map((block) => block.id)
	);
	const photos = new Map<number, string>();
	let size = 0;
	for (const [index, block] of input.blocks.entries()) {
		if (block.id && (block.type === 'photo') !== existingPhotos.has(block.id))
			throw new ValidationError('Foto tidak sesuai dengan bagian artikel.');
		if (block.type !== 'photo') continue;
		if (getSitePageDefinition(slug)?.kind !== 'article')
			throw new ValidationError('Gambar hanya tersedia untuk artikel.');
		let file = uploads.get(index);
		if (Boolean(file) !== Boolean(block.upload))
			throw new ValidationError('Pilih kembali gambar pada bagian ' + (index + 1) + '.');
		if (block.galleryId) {
			const item = await getGalleryItemForAdmin(block.galleryId);
			if (!item) throw new ValidationError('Foto tidak tersedia lagi di galeri.');
			const bytes = await readGalleryObject(item.imagePath, UPLOAD_LIMITS.gallery);
			file = new File([new Uint8Array(bytes)], item.imagePath.split('/').pop() ?? '', {
				type: contentTypeForFile(item.imagePath)
			});
		}
		if (file) {
			size += file.size;
			if (size > UPLOAD_LIMITS.original)
				throw new ValidationError('Simpan maksimal 50 MB gambar baru dalam satu kali penyimpanan.');
			photos.set(index, await encodeArticlePhoto(file));
		}
	}
	const ids = input.blocks.flatMap((b) => (b.id ? [b.id] : []));
	if (new Set(ids).size !== ids.length)
		throw new ValidationError('Bagian artikel tidak boleh berulang.');

	if (
		input.status === 'published' &&
		(input.titleId.trim() === '' || input.descriptionId.trim() === '')
	) {
		throw new ValidationError('Judul dan deskripsi wajib diisi sebelum halaman ditayangkan.');
	}

	const existingBlockIds = new Set(current.blocks.map((block) => block.id));
	const keptBlockIds = new Set<string>();

	await db.transaction(async (tx) => {
		if (slug === 'sejarah') {
			await lockHistory(tx);
			if (
				current.slug === 'sejarah' &&
				(await tx.query.sitePage.findFirst({
					where: eq(sitePage.slug, historyDraft),
					columns: { id: true }
				}))
			)
				throw new ConflictError('Draf baru tersedia. Muat ulang halaman.');
		}
		const [locked] = await tx
			.select({ slug: sitePage.slug, updatedAt: sitePage.updatedAt })
			.from(sitePage)
			.where(eq(sitePage.id, current.id))
			.for('update');
		if (
			!locked ||
			locked.slug !== current.slug ||
			locked.updatedAt.getTime() !== current.updatedAt.getTime()
		)
			throw new ConflictError('Versi halaman berubah. Muat ulang sebelum menyimpan.');
		const publishRevision = current.slug === historyDraft && input.status === 'published';
		if (
			slug === 'sejarah' &&
			(current.blocks.length ||
				current.translations.some(
					(t) => t.title || t.description || t.eyebrow || t.verificationNote
				))
		) {
			await copyHistory(tx, current.id, archivePrefix + crypto.randomUUID());
		}
		if (publishRevision) {
			const [previous] = await tx
				.update(sitePage)
				.set({ slug: archivePrefix + crypto.randomUUID(), status: 'draft' })
				.where(and(eq(sitePage.slug, slug), eq(sitePage.status, 'published')))
				.returning({ id: sitePage.id });
			if (!previous) throw new ConflictError('Versi tayang tidak ditemukan.');
		}
		await tx
			.update(sitePage)
			.set({
				slug: publishRevision ? slug : current.slug,
				status: input.status,
				updatedAt: new Date()
			})
			.where(eq(sitePage.id, current.id));

		for (const locale of locales) {
			const fields = localizedSitePageFields(input, locale);

			await tx
				.insert(sitePageTranslation)
				.values({
					pageId: current.id,
					locale,
					...fields
				})
				.onConflictDoUpdate({
					target: [sitePageTranslation.pageId, sitePageTranslation.locale],
					set: fields
				});
		}

		for (const [index, block] of input.blocks.entries()) {
			let blockId = block.id;

			if (blockId) {
				if (!existingBlockIds.has(blockId)) {
					throw new ValidationError('Bagian artikel tidak valid.');
				}

				await tx
					.update(sitePageBlock)
					.set({
						type: block.type,
						sortOrder: index,
						imageBase64: photos.get(index),
						updatedAt: new Date()
					})
					.where(and(eq(sitePageBlock.id, blockId), eq(sitePageBlock.pageId, current.id)));
			} else {
				const [created] = await tx
					.insert(sitePageBlock)
					.values({
						pageId: current.id,
						type: block.type,
						imageBase64: photos.get(index),
						sortOrder: index
					})
					.returning({ id: sitePageBlock.id });

				if (!created) {
					throw new Error('Gagal membuat bagian artikel.');
				}

				blockId = created.id;
			}

			keptBlockIds.add(blockId);

			const translations: Record<Locale, SitePageBlockTranslation> = {
				id: { heading: block.headingId, body: block.bodyId },
				en: { heading: block.headingEn, body: block.bodyEn }
			};

			for (const locale of locales) {
				const fields = translations[locale];

				await tx
					.insert(sitePageBlockTranslation)
					.values({
						blockId,
						locale,
						...fields
					})
					.onConflictDoUpdate({
						target: [sitePageBlockTranslation.blockId, sitePageBlockTranslation.locale],
						set: fields
					});
			}
		}

		for (const existingId of existingBlockIds) {
			if (!keptBlockIds.has(existingId)) {
				await tx.delete(sitePageBlock).where(eq(sitePageBlock.id, existingId));
			}
		}
	});

	return toAdminView(await editablePage(slug));
}

type SitePageDataRow = Pick<SitePageRow, 'slug' | 'status' | 'updatedAt' | 'translations' | 'data'>;

function translationData(translations: SitePageRow['translations'], locale: Locale): unknown {
	return translations.find((item) => item.locale === locale)?.data ?? {};
}

function translationMeta(translations: SitePageRow['translations'], locale: Locale): SitePageMeta {
	const translation = translations.find((item) => item.locale === locale);

	return {
		title: translation?.title ?? '',
		description: translation?.description ?? ''
	};
}

function toDataAdminView(page: SitePageDataRow): SitePageDataAdmin {
	return {
		slug: page.slug,
		status: page.status,
		updatedAt: page.updatedAt.toISOString(),
		data: {
			id: translationData(page.translations, 'id'),
			en: translationData(page.translations, 'en')
		},
		meta: {
			id: translationMeta(page.translations, 'id'),
			en: translationMeta(page.translations, 'en')
		},
		shared: page.data
	};
}

export async function getOrCreateSitePageData(slug: string): Promise<SitePageDataAdmin> {
	return toDataAdminView(await ensureSitePage(slug));
}

export interface SaveSitePageDataInput {
	status: 'draft' | 'published';
	content: Record<Locale, unknown>;
	meta: Record<Locale, SitePageMeta>;
	shared: unknown;
}

export async function saveSitePageData(
	slug: string,
	input: SaveSitePageDataInput
): Promise<SitePageDataAdmin> {
	const current = await ensureSitePage(slug);

	await db.transaction(async (tx) => {
		await tx
			.update(sitePage)
			.set({ status: input.status, data: input.shared, updatedAt: new Date() })
			.where(eq(sitePage.id, current.id));

		for (const locale of locales) {
			await tx
				.insert(sitePageTranslation)
				.values({
					pageId: current.id,
					locale,
					title: input.meta[locale].title,
					description: input.meta[locale].description,
					data: input.content[locale]
				})
				.onConflictDoUpdate({
					target: [sitePageTranslation.pageId, sitePageTranslation.locale],
					set: {
						title: input.meta[locale].title,
						description: input.meta[locale].description,
						data: input.content[locale]
					}
				});
		}
	});

	return getOrCreateSitePageData(slug);
}

export async function getPublishedSitePageData(slug: string): Promise<SitePageDataAdmin | null> {
	const page = await db.query.sitePage.findFirst({
		where: and(eq(sitePage.slug, slug), eq(sitePage.status, 'published')),
		with: { translations: true }
	});

	return page ? toDataAdminView(page) : null;
}

export async function getPublishedSitePage(
	slug: string,
	locale: Locale
): Promise<SitePageView | null> {
	const page = await db.query.sitePage.findFirst({
		where: and(eq(sitePage.slug, slug), eq(sitePage.status, 'published')),
		with: {
			translations: true,
			blocks: {
				columns: { imageBase64: false },
				with: { translations: true },
				orderBy: [asc(sitePageBlock.sortOrder), asc(sitePageBlock.createdAt)]
			}
		}
	});

	return page ? articleView(page, locale) : null;
}

export async function getHistoryPreview(): Promise<SitePageView | null> {
	return articleView(await editablePage('sejarah'), 'id');
}

export async function articlePhoto(id: string, admin: boolean): Promise<string | null> {
	const [photo] = await db
		.select({ bytes: sitePageBlock.imageBase64 })
		.from(sitePageBlock)
		.innerJoin(sitePage, eq(sitePage.id, sitePageBlock.pageId))
		.where(
			and(
				eq(sitePageBlock.id, id),
				eq(sitePageBlock.type, 'photo'),
				admin
					? or(historyWhere, eq(sitePage.slug, 'panduan'))
					: and(inArray(sitePage.slug, ['sejarah', 'panduan']), eq(sitePage.status, 'published'))
			)
		);
	return photo?.bytes ?? null;
}

function articleView(page: SitePageRow, locale: Locale): SitePageView | null {
	const pageTranslations: Record<Locale, SitePageTranslation> = {
		id: translationFor(page, 'id'),
		en: translationFor(page, 'en')
	};
	const mergedPage = mergeSitePageTranslation(locale, pageTranslations);

	const blocks: SitePageBlockView[] = [];
	let fallbackUsed = mergedPage.fallbackUsed;

	for (const block of page.blocks) {
		if (block.type === 'editor') continue;
		const blockTranslations: Record<Locale, SitePageBlockTranslation> = {
			id: blockTranslationFor(block, 'id'),
			en: blockTranslationFor(block, 'en')
		};
		const mergedBlock = mergeSitePageBlockTranslation(locale, blockTranslations);

		if (mergedBlock.fallbackUsed) fallbackUsed = true;

		if (mergedBlock.fields.heading.trim() === '' && mergedBlock.fields.body.trim() === '') {
			continue;
		}

		blocks.push({
			id: block.id,
			type: isSitePageBlockType(block.type) ? block.type : 'section',
			heading: mergedBlock.fields.heading,
			body: mergedBlock.fields.body
		});
	}

	if (
		mergedPage.fields.title.trim() === '' &&
		mergedPage.fields.description.trim() === '' &&
		blocks.length === 0
	) {
		return null;
	}

	return {
		slug: page.slug,
		eyebrow: mergedPage.fields.eyebrow,
		title: mergedPage.fields.title,
		description: mergedPage.fields.description,
		verificationNote: mergedPage.fields.verificationNote,
		updatedAt: page.updatedAt.toISOString(),
		fallbackUsed,
		blocks
	};
}

export async function historyContent(
	id: string
): Promise<SitePageAdmin & { photos: Record<string, string | null> }> {
	const row = await db.query.sitePage.findFirst({
		where: and(historyWhere, eq(sitePage.id, id)),
		with: {
			translations: true,
			blocks: {
				columns: { imageBase64: false },
				extras: { digest: sql<string | null>`md5("image_base64")`.as('photo_digest') },
				with: { translations: true },
				orderBy: [asc(sitePageBlock.sortOrder), asc(sitePageBlock.createdAt)]
			}
		}
	});
	if (!row) throw new NotFoundError('Versi tidak ditemukan.');
	return {
		...toAdminView(row),
		photos: Object.fromEntries(row.blocks.map((b) => [b.id, b.digest]))
	};
}
