import { and, eq, inArray, like, or, sql, desc } from 'drizzle-orm';
import { sitePage, sitePageTranslation } from './app.schema.ts';
import { db } from './index.ts';

export const historyDraft = 'sejarah-draft';
export const archivePrefix = 'sejarah-archive-';
export const historyWhere = or(
	inArray(sitePage.slug, ['sejarah', historyDraft]),
	and(like(sitePage.slug, archivePrefix + '%'), eq(sitePage.status, 'draft'))
);
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Summary = Pick<typeof sitePage.$inferSelect, 'id' | 'slug' | 'updatedAt' | 'status'> & {
	title: string | null;
};
export async function historyRows(): Promise<Summary[]> {
	return db
		.select({
			id: sitePage.id,
			slug: sitePage.slug,
			updatedAt: sitePage.updatedAt,
			status: sitePage.status,
			title: sitePageTranslation.title
		})
		.from(sitePage)
		.leftJoin(
			sitePageTranslation,
			and(eq(sitePageTranslation.pageId, sitePage.id), eq(sitePageTranslation.locale, 'id'))
		)
		.where(historyWhere)
		.orderBy(desc(sitePage.updatedAt), sitePage.id);
}

export async function lockHistory(tx: Tx): Promise<void> {
	// Serialize saves and restores, including when there is no separate draft yet.
	await tx.execute(sql`select pg_advisory_xact_lock(hashtext('site_page:sejarah'))`);
}

// Copy photos inside PostgreSQL and map each translation to its new block UUID.
export async function copyHistory(tx: Tx, source: string, targetSlug: string): Promise<void> {
	const id = crypto.randomUUID();
	await tx.execute(sql`insert into site_page (id,slug,status,sort_order,data,updated_at)
 select ${id},${targetSlug},'draft',sort_order,data,
 case when ${targetSlug}::text like 'sejarah-archive-%' then updated_at else clock_timestamp() end
 from site_page where id=${source}`);
	await tx.execute(sql`insert into site_page_translation(page_id,locale,eyebrow,title,description,verification_note,data)
 select ${id},locale,eyebrow,title,description,verification_note,data from site_page_translation where page_id=${source}`);
	await tx.execute(sql`with ids as materialized (
 select id,gen_random_uuid() as copy_id from site_page_block where page_id=${source}
), copied as (
 insert into site_page_block(id,page_id,type,image_base64,sort_order,created_at)
 select ids.copy_id,${id},b.type,b.image_base64,b.sort_order,b.created_at
 from site_page_block b join ids on ids.id=b.id returning id
)
insert into site_page_block_translation(block_id,locale,heading,body)
 select copied.id,t.locale,t.heading,t.body from site_page_block_translation t
 join ids on ids.id=t.block_id join copied on copied.id=ids.copy_id`);
}
