import { listGalleryItemsForAdmin } from '#lib/server/services/gallery.ts';
import { z } from 'zod';
import { error, fail, redirect } from '@sveltejs/kit';
import { collectFieldErrors } from '#lib/schemas/scene.ts';
import {
	sitePageFormSchema,
	sitePageFormValuesFromAdmin,
	sitePageFormValuesFromRaw
} from '#lib/schemas/site-page.ts';
import { getOrCreateSitePage, saveSitePage } from '#lib/server/services/site-page.ts';
import { getSitePageDefinition } from '#lib/site-pages.ts';
import { AppError } from '#lib/server/errors.ts';
import type { Actions, PageServerLoad } from './$types';

function requireDefinition(slug: string) {
	const definition = getSitePageDefinition(slug);

	if (!definition) {
		error(404, 'Halaman tidak ditemukan.');
	}

	return definition;
}

export const load: PageServerLoad = async ({ params }) => {
	const definition = requireDefinition(params.slug);

	if (definition.kind === 'home') {
		redirect(303, '/admin/home');
	}

	const page = await getOrCreateSitePage(params.slug);

	return {
		page,
		gallery: definition.kind === 'article' ? await listGalleryItemsForAdmin() : [],
		definition,
		values: sitePageFormValuesFromAdmin(page)
	};
};

export const actions: Actions = {
	save: async ({ params, request }) => {
		requireDefinition(params.slug);

		const form = await request.formData();
		const uploads = new Map<number, File>();
		for (const [key, value] of form) {
			if (typeof value === 'string') continue;
			if (!/^photo-(0|[1-9]\d?)$/.test(key) || uploads.has(Number(key.slice(6))))
				error(400, 'Isian foto tidak valid.');
			uploads.set(Number(key.slice(6)), value);
		}
		const parsed = z
			.record(z.string(), z.string())
			.safeParse(Object.fromEntries([...form].filter(([, value]) => typeof value === 'string')));
		if (!parsed.success) error(400, 'Isian halaman tidak valid.');
		const raw = parsed.data;
		const pageId = z.uuid().safeParse(raw.pageId);
		if (!pageId.success) error(400, 'Versi halaman tidak valid. Muat ulang halaman.');
		const result = sitePageFormSchema.safeParse(raw);

		if (!result.success) {
			return fail(400, {
				errors: collectFieldErrors(result.error),
				values: sitePageFormValuesFromRaw(raw)
			});
		}

		try {
			const version = z.iso.datetime().optional().safeParse(raw.version);
			if (!version.success) error(400, 'Versi artikel tidak valid.');
			const updated = await saveSitePage(
				params.slug,
				result.data,
				pageId.data,
				uploads,
				version.data
			);

			return {
				success: true,
				errors: {} as Record<string, string>,
				values: sitePageFormValuesFromAdmin(updated),
				updatedAt: updated.updatedAt
			};
		} catch (cause) {
			if (cause instanceof AppError) {
				const errors: Record<string, string> = { form: cause.message };
				return fail(cause.status, {
					errors,
					values: sitePageFormValuesFromRaw(raw)
				});
			}

			throw cause;
		}
	}
};
