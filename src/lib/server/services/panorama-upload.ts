import { randomUUID } from 'node:crypto';
import { panoramaAsset } from '#lib/server/db/schema.ts';
import { ValidationError } from '#lib/server/errors.ts';
import type { PanoramaReplacement } from '#lib/schemas/panorama-replacement.ts';
import {
	createPanoramaAsset,
	requirePanoramaAsset,
	replacePanoramaFiles,
	type PanoramaAssetInput
} from '#lib/server/services/panorama.ts';
import { deletePanoramaFile, savePanoramaImage } from '#lib/server/storage/index.ts';

export interface PanoramaUploadInput {
	original: File | null;
	thumbnail: File | null;
	preview: File | null;
	projection: string;
}

type PanoramaAsset = typeof panoramaAsset.$inferSelect;

export async function uploadPanoramaAsset(input: PanoramaUploadInput): Promise<PanoramaAsset> {
	const projection = input.projection.trim() || 'equirectangular';

	if (projection.length > 32) {
		throw new ValidationError('Nilai proyeksi tidak valid.');
	}

	if (!input.original || input.original.size === 0) {
		throw new ValidationError('Pilih file panorama asli.');
	}

	if (!input.thumbnail || input.thumbnail.size === 0) {
		throw new ValidationError('Pilih file thumbnail.');
	}

	return saveImages(
		input.original,
		input.thumbnail,
		input.preview,
		projection,
		createPanoramaAsset
	);
}

export async function replacePanorama(input: PanoramaReplacement): Promise<PanoramaAsset> {
	const asset = await requirePanoramaAsset(input.id);
	return saveImages(
		input.original,
		input.thumbnail ?? null,
		input.preview,
		'equirectangular',
		(files) => replacePanoramaFiles(asset, files),
		asset.thumbnailPath
	);
}

async function saveImages(
	original: File,
	thumbnail: File | null,
	preview: File | null,
	projection: string,
	persist: (files: PanoramaAssetInput) => Promise<PanoramaAsset>,
	existingThumbnail?: string
): Promise<PanoramaAsset> {
	const baseId = randomUUID();
	const savedFiles: string[] = [];

	try {
		const originalImage = await savePanoramaImage(original, 'original', baseId);
		savedFiles.push(originalImage.publicPath);

		let thumbnailPath = existingThumbnail;
		if (thumbnail) {
			const saved = await savePanoramaImage(thumbnail, 'thumbnail', baseId);
			thumbnailPath = saved.publicPath;
			savedFiles.push(thumbnailPath);
		}
		if (!thumbnailPath) throw new ValidationError('Pilih file thumbnail.');

		let previewImage = null;

		if (preview && preview.size > 0) {
			previewImage = await savePanoramaImage(preview, 'preview', baseId);
			savedFiles.push(previewImage.publicPath);
		}

		return await persist({
			originalPath: originalImage.publicPath,
			thumbnailPath,
			previewPath: previewImage?.publicPath ?? null,
			projection,
			width: originalImage.width,
			height: originalImage.height,
			processingStatus: 'processed',
			config: {
				levels: [{ width: originalImage.width }],
				format:
					originalImage.mimeType === 'image/png'
						? 'png'
						: originalImage.mimeType === 'image/webp'
							? 'webp'
							: 'jpg'
			}
		});
	} catch (cause) {
		await Promise.all(savedFiles.map((path) => deletePanoramaFile(path)));
		throw cause;
	}
}
