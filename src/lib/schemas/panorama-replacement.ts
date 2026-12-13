import { z } from 'zod';
import { UPLOAD_LIMITS } from '#lib/upload/limits.ts';

const derivedImage = z.file().min(1).mime('image/jpeg');

export const replacementSchema = z
	.object({
		id: z.uuid(),
		original: z
			.file()
			.min(1)
			.max(UPLOAD_LIMITS.original)
			.mime(['image/jpeg', 'image/png', 'image/webp']),
		preview: derivedImage.max(UPLOAD_LIMITS.preview),
		thumbnail: derivedImage.max(UPLOAD_LIMITS.thumbnail).optional(),
		mode: z.enum(['keep', 'regenerate'])
	})
	.refine((input) => (input.mode === 'regenerate') === Boolean(input.thumbnail), {
		path: ['thumbnail'],
		message: 'Pilihan thumbnail tidak sesuai.'
	});

export type PanoramaReplacement = z.infer<typeof replacementSchema>;
