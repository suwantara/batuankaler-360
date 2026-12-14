import { and, asc, eq, inArray } from 'drizzle-orm';
import type { z } from 'zod';
import { db } from '#lib/server/db/index.ts';
import {
	informationPoint,
	informationPointTranslation,
	hotspot,
	hotspotTranslation
} from '#lib/server/db/schema.ts';
import { ConflictError, NotFoundError } from '#lib/server/errors.ts';
import { locales } from '#lib/i18n/locales.ts';
import type { informationSchema } from '#lib/schemas/scene.ts';

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Information = z.infer<typeof informationSchema>;

function queryPoints() {
	return db.query.informationPoint.findMany({
		with: {
			translations: true,
			placements: {
				columns: { id: true, sceneId: true, informationPointId: true },
				with: {
					scene: {
						columns: { id: true, slug: true },
						with: { translations: true }
					}
				}
			}
		},
		orderBy: asc(informationPoint.createdAt)
	});
}

export async function listInformation(): Promise<Awaited<ReturnType<typeof queryPoints>>> {
	return queryPoints();
}

export async function lockPoint(tx: Transaction, id: string): Promise<void> {
	const [point] = await tx
		.select({ id: informationPoint.id })
		.from(informationPoint)
		.where(eq(informationPoint.id, id))
		.for('update');
	if (!point) throw new NotFoundError('Informasi tidak ditemukan.');
}

export async function saveInformation(
	tx: Transaction,
	input: Information,
	id?: string
): Promise<string> {
	if (id) await lockPoint(tx, id);
	const pointId = id ?? (await tx.insert(informationPoint).values({}).returning())[0].id;
	for (const locale of locales) {
		const text =
			locale === 'id'
				? { title: input.titleId, description: input.bodyId }
				: { title: input.titleEn, description: input.bodyEn };
		await tx
			.insert(informationPointTranslation)
			.values({ pointId, locale, ...text })
			.onConflictDoUpdate({
				target: [informationPointTranslation.pointId, informationPointTranslation.locale],
				set: text
			});
		// Keep legacy per-placement translations compatible with previews and older readers.
		if (id)
			await tx
				.update(hotspotTranslation)
				.set(text)
				.where(
					and(
						eq(hotspotTranslation.locale, locale),
						inArray(
							hotspotTranslation.hotspotId,
							tx.select({ id: hotspot.id }).from(hotspot).where(eq(hotspot.informationPointId, id))
						)
					)
				);
	}
	return pointId;
}

export async function writeInformation(input: Information, id?: string): Promise<string> {
	return db.transaction((tx) => saveInformation(tx, input, id));
}

export async function deleteInformation(id: string): Promise<void> {
	await db.transaction(async (tx) => {
		await lockPoint(tx, id);
		const used = await tx.query.hotspot.findFirst({ where: eq(hotspot.informationPointId, id) });
		if (used) throw new ConflictError('Informasi masih digunakan oleh hotspot.');
		await tx.delete(informationPoint).where(eq(informationPoint.id, id));
	});
}
