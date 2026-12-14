import { test, expect } from '@playwright/test';
import postgres from 'postgres';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const path = '/admin/pages/sejarah/versions';
test('history requires authentication', async ({ request }) => {
	const response = await request.get(path, { maxRedirects: 0 });
	expect(response.status()).toBe(303);
	expect(response.headers().location).toContain('/admin/login');
});

test('restore keeps the live page, the archive, and the previous draft intact', async ({
	page,
	baseURL,
	request
}) => {
	test.skip(process.env.HISTORY_TEST_DB !== '1', 'Requires a disposable local database');
	const url = new URL(process.env.DATABASE_URL!);
	expect(url.hostname).toBe('127.0.0.1');
	expect(url.pathname).toMatch(/^\/history_test_/);
	const sql = postgres(url.toString());
	try {
		await sql.begin(async (tx) => {
			await tx`delete from site_page where slug in ('sejarah','sejarah-draft') or slug like 'sejarah-archive-%'`;
			const bytes = readFileSync('static/images/panoramas/scene-jaba-thumb.jpg').toString('base64');
			for (const [slug, title, status] of [
				['sejarah', 'Sejarah Canggi', 'published'],
				['sejarah-draft', 'Pura Puseh Ganggangan Canggi', 'draft'],
				['sejarah-archive-' + randomUUID(), 'Riwayat Gapura Canggi', 'draft']
			]) {
				const [{ id }] = await tx<
					{ id: string }[]
				>`insert into site_page(slug,status) values (${slug},${status}) returning id`;
				for (const locale of ['id', 'en'])
					await tx`insert into site_page_translation(page_id,locale,title,description) values(${id},${locale},${locale === 'en' ? 'History ' + title : title},'Dokumentasi kawasan pura di Dusun Canggi.')`;
				const [block] = await tx<
					{ id: string }[]
				>`insert into site_page_block(page_id,type,image_base64) values(${id},'photo',${bytes}) returning id`;
				await tx`insert into site_page_block_translation(block_id,locale,heading,body) values(${block.id},'id','Gapura Canggi',${title})`;
			}
		});
		const login = await page.request.post('/admin/login', {
			form: { email: process.env.ADMIN_EMAIL!, password: process.env.ADMIN_PASSWORD! },
			headers: { origin: new URL(baseURL!).origin, accept: 'text/html' },
			maxRedirects: 0
		});
		expect(login.status()).toBe(303);
		await page.goto('/admin/pages/sejarah');
		await page.getByRole('link', { name: 'Riwayat versi' }).click();
		const list = page.getByRole('region', { name: 'Daftar versi' });
		await list
			.locator('div.flex-wrap.items-center.gap-3')
			.filter({ hasText: 'Riwayat Gapura Canggi' })
			.getByText('Pratinjau')
			.click();
		await expect(page.locator('article h2')).toHaveText('Riwayat Gapura Canggi');
		const photo = await page.locator('article img').getAttribute('src');
		expect((await request.get(photo!)).status()).toBe(404);
		expect((await page.request.get(photo!)).status()).toBe(200);
		await list.getByText('Bandingkan').first().click();
		await expect(page.locator('article')).toHaveCount(2);
		await expect(page.getByText('Berbeda', { exact: true })).toHaveCount(2);
		await page.getByRole('button', { name: 'Pulihkan versi' }).click();
		const fields = await page
			.locator('dialog form')
			.evaluate((form) =>
				Object.fromEntries(
					Array.from(form.querySelectorAll('input'), (input) => [input.name, input.value])
				)
			);
		await page.getByRole('button', { name: 'Pulihkan draf' }).click();
		await expect(page).toHaveURL(/\/admin\/pages\/sejarah$/);
		await expect(page.locator('main')).toContainText('Riwayat Gapura Canggi');
		const stale = await page.request.post(path + '?/restore', {
			headers: { origin: new URL(page.url()).origin, accept: 'text/html' },
			form: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, String(v)]))
		});
		expect(stale.status()).toBe(409);
		await page.getByRole('button', { name: 'Simpan draf' }).click();
		await expect(page.getByText('Draf disimpan.')).toBeVisible();
		const rows = await sql<
			{ slug: string; title: string; photo: string }[]
		>`select p.slug,t.title,md5(b.image_base64) as photo from site_page p join site_page_translation t on p.id=t.page_id and t.locale='en' join site_page_block b on b.page_id=p.id where p.slug like 'sejarah%'`;
		expect(rows).toHaveLength(5);
		expect(rows.find((r) => r.slug === 'sejarah')?.title).toBe('History Sejarah Canggi');
		expect(rows.find((r) => r.slug === 'sejarah-draft')?.title).toBe(
			'History Riwayat Gapura Canggi'
		);
		expect(
			rows.some(
				(r) =>
					r.slug.startsWith('sejarah-archive-') &&
					r.title === 'History Pura Puseh Ganggangan Canggi'
			)
		).toBe(true);
		expect(new Set(rows.map((r) => r.photo)).size).toBe(1);
	} finally {
		await sql.end();
	}
});
