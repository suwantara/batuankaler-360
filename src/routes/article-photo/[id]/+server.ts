import { articleImageMime } from '#lib/server/storage/index.ts';
import { error } from '@sveltejs/kit';
import { z } from 'zod';
import { articlePhoto } from '#lib/server/services/site-page.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, locals }) => {
	const id = z.uuid().safeParse(params.id);
	if (!id.success) error(404, 'Foto tidak ditemukan.');
	const encoded = await articlePhoto(id.data, Boolean(locals.user));
	if (!encoded) error(404, 'Foto tidak ditemukan.');
	const bytes = Buffer.from(encoded, 'base64');
	const mime = articleImageMime(bytes);
	if (!mime) error(404, 'Foto tidak ditemukan.');
	return new Response(new Uint8Array(bytes), {
		headers: {
			'Content-Type': mime,
			'Cache-Control': 'private, no-store',
			'X-Robots-Tag': 'noindex',
			'Cross-Origin-Resource-Policy': 'same-origin'
		}
	});
};
