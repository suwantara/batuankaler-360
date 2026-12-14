import { error, fail, redirect } from '@sveltejs/kit';
import { historyQuery, restoreSchema } from '#lib/schemas/history.ts';
import { listHistory, restoreHistory } from '#lib/server/services/history.ts';
import { historyContent } from '#lib/server/services/site-page.ts';
import { AppError } from '#lib/server/errors.ts';
import type { PageServerLoad, Actions } from './$types';

export const load: PageServerLoad = async ({ url, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	const parsed = historyQuery.safeParse(Object.fromEntries(url.searchParams));
	if (!parsed.success) error(400, 'Pilihan versi tidak valid.');
	const versions = await listHistory();
	const current =
		versions.find((v) => v.kind === 'draft') ?? versions.find((v) => v.kind === 'live');
	if (!current) error(404, 'Artikel belum tersedia.');
	const { version = current.id, compare } = parsed.data;
	if (compare === version) error(400, 'Pilih dua versi yang berbeda.');
	if (
		!versions.some((v) => v.id === version) ||
		(compare && !versions.some((v) => v.id === compare))
	)
		error(404, 'Versi tidak ditemukan.');
	try {
		const [selected, other] = await Promise.all([
			historyContent(version),
			compare ? historyContent(compare) : null
		]);
		return { versions, current, selected, other };
	} catch (cause) {
		if (cause instanceof AppError) error(cause.status, cause.message);
		throw cause;
	}
};

export const actions: Actions = {
	restore: async ({ request }) => {
		const input = restoreSchema.safeParse(Object.fromEntries(await request.formData()));
		if (!input.success) return fail(400, { message: 'Pilihan versi tidak valid.' });
		try {
			await restoreHistory(input.data);
		} catch (cause) {
			if (cause instanceof AppError) return fail(cause.status, { message: cause.message });
			throw cause;
		}
		redirect(303, '/admin/pages/sejarah');
	}
};
