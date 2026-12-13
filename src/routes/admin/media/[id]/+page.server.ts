import { error, fail } from '@sveltejs/kit';
import { AppError } from '#lib/server/errors.ts';
import { z } from 'zod';
import { replacementSchema } from '#lib/schemas/panorama-replacement.ts';
import { replacePanorama } from '#lib/server/services/panorama-upload.ts';
import {
	panoramaUsage,
	getPanoramaAsset,
	updatePanoramaThumbnail
} from '#lib/server/services/panorama.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	if (!z.uuid().safeParse(params.id).success) error(404, 'Aset panorama tidak ditemukan.');
	const asset = await getPanoramaAsset(params.id);

	if (!asset) {
		error(404, 'Aset panorama tidak ditemukan.');
	}

	return { asset, usage: await panoramaUsage(asset.id) };
};

export const actions: Actions = {
	replace: async ({ params, request }) => {
		const form = await request.formData();
		const parsed = replacementSchema.safeParse({ ...Object.fromEntries(form), id: params.id });
		if (!parsed.success)
			return fail(400, { replacementError: 'Periksa format, ukuran foto, dan pilihan thumbnail.' });
		try {
			const asset = await replacePanorama(parsed.data);
			return { replaced: true, asset };
		} catch (cause) {
			if (cause instanceof AppError) return fail(cause.status, { replacementError: cause.message });
			console.error('Panorama replacement failed', cause);
			return fail(500, { replacementError: 'Gagal mengganti panorama.' });
		}
	},
	updateThumbnail: async ({ params, request }) => {
		const formData = await request.formData();
		const thumbnail = formData.get('thumbnail');

		if (!(thumbnail instanceof File) || thumbnail.size === 0) {
			return fail(400, { thumbnailError: 'Pilih file thumbnail baru.' });
		}

		try {
			const asset = await updatePanoramaThumbnail(params.id, thumbnail);

			return {
				success: true,
				asset
			};
		} catch (cause) {
			if (cause instanceof AppError) {
				return fail(cause.status, { thumbnailError: cause.message });
			}

			console.error('Panorama thumbnail update failed', cause);
			return fail(500, { thumbnailError: 'Gagal memperbarui thumbnail panorama.' });
		}
	}
};
