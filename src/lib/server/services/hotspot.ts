import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import {
	hotspot,
	hotspotTranslation,
	scene,
	informationPointTranslation,
	sceneTranslation
} from '#lib/server/db/schema.ts';
import { lockPoint, saveInformation, type Transaction } from './information.ts';
import { ConflictError, NotFoundError, ValidationError } from '#lib/server/errors.ts';
import { locales, type Locale } from '#lib/i18n/locales.ts';

export interface HotspotTranslationInput {
	label: string;
	title: string;
	description: string;
	externalUrl: string | null;
}

export interface HotspotInput {
	sceneId: string;
	type: 'navigation' | 'information' | 'external';
	targetSceneId: string | null;
	informationPointId: string | null;
	arrival: { yaw: number; pitch: number } | null;
	reverse: { yaw: number; pitch: number } | null;
	yaw: number;
	pitch: number;
	sortOrder: number;
	isActive: boolean;
	translations: Record<Locale, HotspotTranslationInput>;
}

export async function listAllHotspotsForAdmin() {
	return db.query.hotspot.findMany({
		with: {
			scene: { with: { translations: true } },
			targetScene: { with: { translations: true } },
			translations: true
		},
		orderBy: [asc(hotspot.sortOrder), asc(hotspot.createdAt)]
	});
}

export async function listHotspotsForScene(sceneId: string) {
	return db.query.hotspot.findMany({
		where: eq(hotspot.sceneId, sceneId),
		with: {
			translations: true,
			targetScene: {
				with: { translations: true }
			}
		},
		orderBy: [asc(hotspot.sortOrder)]
	});
}

export async function getHotspotForAdmin(id: string) {
	return db.query.hotspot.findFirst({
		where: eq(hotspot.id, id),
		with: {
			translations: true,
			targetScene: {
				with: { translations: true }
			}
		}
	});
}

type Row = typeof hotspot.$inferSelect;

async function storePlacement(tx: Transaction, input: HotspotInput, id?: string): Promise<Row> {
	const texts = structuredClone(input.translations);
	let informationPointId = null;
	if (input.type === 'information') {
		if (input.informationPointId) {
			informationPointId = input.informationPointId;
			await lockPoint(tx, informationPointId);
			const shared = await tx
				.select()
				.from(informationPointTranslation)
				.where(eq(informationPointTranslation.pointId, informationPointId));
			for (const locale of locales) {
				const translation = shared.find((t) => t.locale === locale);
				if (!translation) throw new ValidationError('Lengkapi terjemahan di Bank Informasi.');
				texts[locale].title = translation.title;
				texts[locale].description = translation.description;
			}
		} else {
			informationPointId = await saveInformation(tx, {
				titleId: texts.id.title,
				bodyId: texts.id.description,
				titleEn: texts.en.title,
				bodyEn: texts.en.description
			});
		}
	}
	const fields = {
		sceneId: input.sceneId,
		type: input.type,
		informationPointId,
		targetSceneId: input.type === 'navigation' ? input.targetSceneId : null,
		arrivalYaw: input.arrival?.yaw ?? null,
		arrivalPitch: input.arrival?.pitch ?? null,
		yaw: input.yaw,
		pitch: input.pitch,
		sortOrder: input.sortOrder,
		isActive: input.isActive
	};
	const [row] = id
		? await tx
				.update(hotspot)
				.set({ ...fields, updatedAt: new Date() })
				.where(and(eq(hotspot.id, id), eq(hotspot.sceneId, input.sceneId)))
				.returning()
		: await tx.insert(hotspot).values(fields).returning();
	if (!row) throw new NotFoundError('Hotspot tidak ditemukan.');
	for (const locale of locales) {
		await tx
			.insert(hotspotTranslation)
			.values({ hotspotId: row.id, locale, ...texts[locale] })
			.onConflictDoUpdate({
				target: [hotspotTranslation.hotspotId, hotspotTranslation.locale],
				set: texts[locale]
			});
	}
	return row;
}

async function savePlacement(input: HotspotInput, id?: string): Promise<Row> {
	const targetId = input.type === 'navigation' ? input.targetSceneId : null;
	if (input.type === 'navigation' && (!targetId || targetId === input.sceneId))
		throw new ValidationError('Pilih scene tujuan lain yang sudah tayang.');
	if (!targetId && (input.arrival || input.reverse))
		throw new ValidationError('Koordinat tujuan hanya untuk navigasi.');
	return db.transaction(async (tx) => {
		// Lock both endpoints in stable order before checking for a reverse route.
		const endpoints = await tx
			.select({ id: scene.id, status: scene.status, slug: scene.slug })
			.from(scene)
			.where(inArray(scene.id, targetId ? [input.sceneId, targetId] : [input.sceneId]))
			.orderBy(asc(scene.id))
			.for('update');
		const source = endpoints.find((item) => item.id === input.sceneId);
		if (!source) throw new NotFoundError('Scene tidak ditemukan.');
		if (targetId && !endpoints.some((item) => item.id === targetId && item.status === 'published'))
			throw new ValidationError('Scene tujuan harus sudah tayang.');
		if (input.reverse && targetId) {
			if (source.status !== 'published')
				throw new ValidationError('Tayangkan scene asal sebelum membuat jalur kembali.');
			const existing = await tx.query.hotspot.findFirst({
				where: and(
					eq(hotspot.sceneId, targetId),
					eq(hotspot.targetSceneId, source.id),
					eq(hotspot.type, 'navigation')
				)
			});
			if (existing)
				throw new ConflictError(
					'Jalur kembali sudah ada. Nonaktifkan opsi jalur kembali untuk melanjutkan.'
				);
			const names = await tx
				.select()
				.from(sceneTranslation)
				.where(eq(sceneTranslation.sceneId, source.id));
			const fallback = source.slug;
			function back(locale: Locale): HotspotTranslationInput {
				const title = names.find((item) => item.locale === locale)?.title ?? fallback;
				const label = (locale === 'id' ? 'Kembali ke ' : 'Back to ') + title;
				return { label: label.slice(0, 200), title, description: label, externalUrl: null };
			}
			await storePlacement(tx, {
				...input,
				sceneId: targetId,
				targetSceneId: source.id,
				...input.reverse,
				arrival: null,
				reverse: null,
				translations: { id: back('id'), en: back('en') }
			});
		}
		return storePlacement(tx, input, id);
	});
}

export async function createHotspot(input: HotspotInput): Promise<Row> {
	return savePlacement(input);
}

export async function updateHotspot(id: string, input: HotspotInput): Promise<Row> {
	return savePlacement(input, id);
}

export async function deleteHotspot(id: string, sceneId: string): Promise<void> {
	const [removed] = await db
		.delete(hotspot)
		.where(and(eq(hotspot.id, id), eq(hotspot.sceneId, sceneId)))
		.returning({ id: hotspot.id });
	if (!removed) throw new NotFoundError('Hotspot tidak ditemukan.');
}
