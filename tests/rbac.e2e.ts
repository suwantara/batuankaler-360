import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

async function login(page: Page, email: string, password: string): Promise<void> {
	await page.goto('/admin/login');
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: /masuk/i }).click();
}

test('account lifecycle and server permissions', async ({ page, browser, baseURL }) => {
	test.skip(process.env.RBAC_TEST_DB !== '1', 'Requires a disposable seeded database');
	const email = randomUUID() + '@example.com';
	const password = randomUUID();
	await login(page, process.env.ADMIN_EMAIL!, process.env.ADMIN_PASSWORD!);
	await page.waitForURL('**/admin/dashboard');
	await page.goto('/admin/users');
	await page.getByText('Tambah akun').click();
	await page.getByLabel('Nama', { exact: true }).fill('Test Reviewer');
	await page.getByLabel('Email', { exact: true }).fill(email);
	await page.getByLabel(/Kata sandi/).fill(password);
	await page.getByRole('button', { name: 'Buat akun' }).click();
	const row = page.locator('form').filter({ hasText: email });
	await expect(row).toBeVisible();
	const member = await browser.newPage({ baseURL });
	try {
		await login(member, email, password);
		await member.waitForURL('**/admin/dashboard');
		const post = async (path: string): Promise<number> =>
			(
				await member.request.post(path, {
					form: {},
					headers: { accept: 'text/html', origin: new URL(member.url()).origin },
					maxRedirects: 0
				})
			).status();
		expect((await member.request.get('/admin/users')).status()).toBe(403);
		expect(await post('/admin/media/upload/api')).toBe(403);
		await member.goto('/admin/media');
		await expect(member.getByTestId('delete-asset')).toHaveCount(0);
		await member.getByPlaceholder('Nama atau lokasi file').fill('scene-jaba');
		await expect(member.getByTestId('asset-row')).toHaveCount(1);
		await row.locator('[name=role]').selectOption('editor');
		await row.getByRole('button').click();
		await expect(page.getByText('Akses akun disimpan.')).toBeVisible();
		await member.goto('/admin/media');
		await expect(member).toHaveURL(/login/);
		const signIn = async () =>
			member.request.post('/admin/login', {
				headers: { accept: 'text/html', origin: new URL(member.url()).origin },
				form: { email, password },
				maxRedirects: 0
			});
		expect((await signIn()).status()).toBe(303);
		expect(await post('/admin/media?/delete')).toBe(403);
		expect(await post('/admin/settings?/testStorage')).toBe(403);
		expect((await member.request.get('/admin/settings/backup')).status()).toBe(403);
		expect(await post('/admin/media/upload/api')).toBe(400);
		await row.locator('[name=isActive]').selectOption('false');
		await Promise.all([
			page.waitForResponse((r) => r.url().endsWith('?/access')),
			row.getByRole('button').click()
		]);
		await member.goto('/admin/media');
		await expect(member).toHaveURL(/login/);
		expect((await signIn()).status()).toBe(400);
		await expect(member).toHaveURL(/login/);
	} finally {
		await member.close();
	}
});

test('toggles password visibility without submitting the account form', async ({ page }) => {
	test.skip(
		!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD,
		'Admin credentials are not configured.'
	);
	await login(page, process.env.ADMIN_EMAIL!, process.env.ADMIN_PASSWORD!);
	await page.waitForURL('**/admin/dashboard');
	await page.goto('/admin/users');
	const summary = page.getByText('Tambah akun');
	await summary.click();
	const field = page.getByLabel(/Kata sandi/);
	const value = randomUUID();
	await expect(field).toHaveAttribute('type', 'password');
	await field.fill(value);
	const reveal = page.getByRole('button', { name: 'Tampilkan sandi' });
	await reveal.click();
	await expect(field).toHaveAttribute('type', 'text');
	await page.getByRole('button', { name: 'Sembunyikan sandi' }).click();
	await expect(field).toHaveAttribute('type', 'password');
	await reveal.click();
	await summary.click();
	await expect(field).toHaveAttribute('type', 'password');
	await summary.click();
	await expect(field).toHaveValue(value);
});
