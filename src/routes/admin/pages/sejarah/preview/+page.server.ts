import { error } from '@sveltejs/kit';
import { getHistoryPreview } from '#lib/server/services/site-page.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	const page = await getHistoryPreview();
	if (!page) error(404, 'Belum ada isi untuk ditinjau.');
	return { page };
};
