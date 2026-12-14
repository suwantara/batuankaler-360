import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { sitePage } from '../db/app.schema.ts';
import {
	archivePrefix,
	copyHistory,
	historyDraft,
	historyRows,
	historyWhere,
	lockHistory
} from '../db/history.ts';
import { ConflictError, NotFoundError } from '../errors.ts';
import type { RestoreInput } from '#lib/schemas/history.ts';

export interface HistoryVersion {
	id: string;
	title: string;
	date: string;
	kind: 'archive' | 'live' | 'draft';
}
export async function listHistory(): Promise<HistoryVersion[]> {
	return (await historyRows()).map((row) => ({
		id: row.id,
		title: row.title?.trim() || 'Tanpa judul',
		date: row.updatedAt.toISOString(),
		kind: row.slug.startsWith(archivePrefix)
			? 'archive'
			: row.status === 'published'
				? 'live'
				: 'draft'
	}));
}

export async function restoreHistory(input: RestoreInput): Promise<void> {
	await db.transaction(async (tx) => {
		await lockHistory(tx);
		const rows = await tx
			.select({
				id: sitePage.id,
				slug: sitePage.slug,
				status: sitePage.status,
				updatedAt: sitePage.updatedAt
			})
			.from(sitePage)
			.where(historyWhere)
			.for('update');
		const base = rows.find((row) => row.slug === 'sejarah');
		const current = rows.find((row) => row.slug === historyDraft) ?? base;
		const source = rows.find((row) => row.id === input.source);
		if (!source) throw new NotFoundError('Versi tidak ditemukan.');
		if (
			!base ||
			!current ||
			current.id !== input.current ||
			current.updatedAt.toISOString() !== input.version ||
			source.id === current.id
		)
			throw new ConflictError('Versi aktif berubah. Muat ulang riwayat sebelum memulihkan.');
		if (current.status === 'draft') {
			await tx
				.update(sitePage)
				.set({ slug: archivePrefix + crypto.randomUUID() })
				.where(and(eq(sitePage.id, current.id), eq(sitePage.status, 'draft')));
		}
		await copyHistory(tx, source.id, base.status === 'published' ? historyDraft : 'sejarah');
	});
}
