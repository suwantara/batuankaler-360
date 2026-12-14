import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;

function hasPgDump(): boolean {
	try {
		execFileSync('pg_dump', ['--version'], { stdio: 'ignore' });
		return true;
	} catch {
		return false;
	}
}

let adminCookies: Awaited<ReturnType<BrowserContext['cookies']>> | undefined;

async function startPoint(page: Page, kind: 'information' | 'navigation'): Promise<void> {
	const form = page.locator('#hotspot-baru');
	const next = form.getByRole('button', { name: 'Lanjutkan' });
	await expect(next).toBeDisabled();
	const canvas = form.locator('canvas');
	await expect(canvas).toBeVisible({ timeout: 15000 });
	await form.getByRole('application').click();
	await expect(form.locator('.coordinate-pick-marker')).toHaveCount(1);
	await next.click();
	await form
		.getByRole('button', { name: kind === 'information' ? /Titik informasi/ : /Titik perpindahan/ })
		.click();
}

async function loginAsAdmin(page: Page): Promise<void> {
	if (adminCookies) {
		await page.context().addCookies(adminCookies);
		await page.goto('/admin/dashboard');
		await expect(page).toHaveURL(/\/admin\/dashboard/);
		return;
	}

	await page.goto('/admin/login');
	await page.getByLabel('Email').fill(adminEmail!);
	await page.getByLabel('Password').fill(adminPassword!);
	await page.getByRole('button', { name: 'Masuk' }).click();
	await expect(page).toHaveURL(/\/admin\/dashboard/);

	adminCookies = await page.context().cookies();
}

test.describe('public website', () => {
	test('redirects the root path to the Indonesian home page', async ({ page }) => {
		await page.goto('/');
		await expect(page).toHaveURL(/\/id$/);
		await expect(page.getByRole('heading', { level: 1 })).toContainText('Pura Batuan Kaler');
	});

	test('sets baseline security headers', async ({ request }) => {
		const response = await request.get('/id');
		const headers = response.headers();

		expect(headers['x-content-type-options']).toBe('nosniff');
		expect(headers['x-frame-options']).toBe('DENY');
		expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
		expect(headers['cross-origin-opener-policy']).toBe('same-origin');
		expect(headers['permissions-policy']).toContain('camera=()');
	});

	test('serves SEO discovery files and bilingual metadata', async ({ page, request }) => {
		const robots = await request.get('/robots.txt');
		expect(robots.status()).toBe(200);
		expect(robots.headers()['content-type']).toContain('text/plain');
		const robotsText = await robots.text();
		expect(robotsText).toContain('Sitemap: http://127.0.0.1:4173/sitemap.xml');
		expect(robotsText).toContain('Disallow: /admin');

		const sitemap = await request.get('/sitemap.xml');
		expect(sitemap.status()).toBe(200);
		expect(sitemap.headers()['content-type']).toContain('application/xml');
		const sitemapText = await sitemap.text();
		expect(sitemapText).toContain('<loc>http://127.0.0.1:4173/id/tour/jaba-pura</loc>');
		expect(sitemapText).toContain('<loc>http://127.0.0.1:4173/en/tour/jaba-pura</loc>');
		expect(sitemapText).toContain('<lastmod>');
		expect(sitemapText).toContain('hreflang="x-default"');

		await page.goto('/en/tour/jaba-pura');
		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
			'href',
			'http://127.0.0.1:4173/en/tour/jaba-pura'
		);
		await expect(page.locator('link[rel="alternate"][hreflang="id"]')).toHaveAttribute(
			'href',
			'http://127.0.0.1:4173/id/tour/jaba-pura'
		);
		await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
			'href',
			'http://127.0.0.1:4173/en/tour/jaba-pura'
		);
		await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
			'content',
			/^http:\/\/127\.0\.0\.1:4173\/.+\.(jpg|jpeg|png|webp|avif)$/
		);

		const jsonLd = await page.locator('script[type="application/ld+json"]').textContent();
		expect(jsonLd).toContain('"@type":"WebPage"');
		expect(jsonLd).toContain('"@type":"BreadcrumbList"');
	});

	test('marks admin routes as noindex', async ({ request }) => {
		const response = await request.get('/admin/login');

		expect(response.status()).toBe(200);
		expect(response.headers()['x-robots-tag']).toBe('noindex, nofollow');
	});

	test('switches language from the header', async ({ page }) => {
		await page.goto('/id');
		await page.getByRole('link', { name: 'Ganti bahasa' }).click();
		await expect(page).toHaveURL(/\/en$/);
		await expect(
			page
				.getByRole('navigation', { name: 'Main navigation' })
				.getByRole('link', { name: 'Home', exact: true })
		).toBeVisible();
		await expect(page.getByRole('heading', { level: 1 })).toContainText('Pura Batuan Kaler');
	});

	test('renders the temple location map', async ({ page }) => {
		await page.goto('/id/panduan');

		const map = page.locator('iframe[title="Peta lokasi Pura Batuan Kaler"]');
		await expect(map).toBeVisible();
		await expect(map).toHaveAttribute('src', /google\.com\/maps\?/);
		await expect(page.getByRole('link', { name: 'Buka di Google Maps' })).toHaveAttribute(
			'href',
			/google\.com\/maps\/search/
		);
		await expect(page.getByRole('link', { name: 'Petunjuk arah' })).toHaveAttribute(
			'href',
			/google\.com\/maps\/dir/
		);
	});

	test('lists published areas and opens an area detail', async ({ page }) => {
		await page.goto('/id/area');
		await expect(page.getByRole('heading', { level: 1 })).toContainText(
			'Tiga bagian, satu alur kunjungan.'
		);

		const areaLink = page.getByRole('link', { name: /Jaba Pura/ }).first();
		await expect(areaLink).toHaveAttribute('href', /\/id\/area\/jaba-pura/);
		await areaLink.click();

		await expect(page).toHaveURL(/\/id\/area\/jaba-pura$/);
		await expect(page.getByRole('heading', { level: 1, name: 'Jaba Pura' })).toBeVisible();
		await expect(page.getByText('Scene di area ini')).toBeVisible();
		await expect(page.getByRole('link', { name: /Jelajahi Virtual Tour/ }).first()).toBeVisible();
	});

	test('renders the panorama viewer controls', async ({ page }) => {
		await page.goto('/id/tour');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jelajahi Pura Batuan Kaler');
		await expect(page.locator('canvas')).toBeVisible({ timeout: 15_000 });
		await expect(page.getByRole('button', { name: 'Perbesar' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Layar penuh' })).toBeVisible();
	});

	test('hides hotspots once and preserves the choice across scenes', async ({ page }) => {
		await page.goto('/id/tour');
		const viewer = page.getByRole('application');
		const show = page.getByRole('button', { name: 'Tampilkan hotspot' });
		const hide = page.getByRole('button', { name: 'Sembunyikan hotspot' });
		const info = page.getByRole('button', { name: 'Informasi gapura' });
		await expect(hide).toBeVisible({ timeout: 15000 });
		await expect(show).toBeVisible({ timeout: 6000 });
		await expect(info).toHaveCount(0);
		await viewer.scrollIntoViewIfNeeded();
		const rect = await viewer.boundingBox();
		if (!rect) throw new Error('Viewer tidak terlihat');
		await page.mouse.move(rect.x + 65, rect.y + 180);
		await page.mouse.down();
		await page.mouse.move(rect.x + 110, rect.y + 180, { steps: 6 });
		await page.mouse.move(rect.x + 65, rect.y + 180, { steps: 6 });
		await page.mouse.up();
		await expect(show).toBeVisible();
		await viewer.click({ position: { x: 65, y: 180 } });
		await expect(info).toBeVisible();
		await hide.click();
		await page
			.getByRole('region', { name: 'Daftar scene' })
			.getByRole('button', { name: 'Madya Mandala 02' })
			.click();
		await expect(page).toHaveURL('/id/tour/madya-mandala');
		await expect(show).toBeVisible();
		await show.click();
		await expect(hide).toBeVisible();
	});

	test('switches scenes from the scene list', async ({ page }) => {
		await page.goto('/id/tour');

		const sceneList = page.getByRole('region', { name: 'Daftar scene' });
		await expect(sceneList.getByRole('button', { name: 'Madya Mandala 02' })).toBeVisible({
			timeout: 15_000
		});
		await expect(page.locator('canvas')).toBeVisible({ timeout: 15_000 });
		await sceneList.getByRole('button', { name: 'Madya Mandala 02' }).click();
		await expect(page).toHaveURL('/id/tour/madya-mandala');
		await expect(page.locator('h1')).toHaveText('Jelajahi Pura Batuan Kaler');
		await page.reload();
		await expect(page.locator('h1')).toHaveText('Jelajahi Pura Batuan Kaler');

		await expect(page.getByRole('heading', { level: 2, name: 'Madya Mandala' })).toBeVisible();
		await expect(sceneList.getByRole('button', { name: 'Madya Mandala 02' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
	});

	test('navigates between scenes through a hotspot', async ({ page }) => {
		await page.goto('/id/tour');

		const hotspot = page.getByRole('button', { name: 'Menuju Madya Mandala' });
		await expect(hotspot).toBeVisible({ timeout: 15_000 });
		// Batasi tinggi daftar agar scene tujuan di luar area terlihat pada data seed.
		const list = page.getByRole('region', { name: 'Daftar scene' });
		const target = list.getByRole('button', { name: 'Madya Mandala 02' });
		await target.evaluate((button) => {
			if (button.parentElement) button.parentElement.style.maxHeight = '90px';
		});
		const visibleInList = () =>
			target.evaluate((button) => {
				const bounds = button.parentElement?.getBoundingClientRect();
				const item = button.getBoundingClientRect();
				return !!bounds && item.top >= bounds.top && item.bottom <= bounds.bottom;
			});
		expect(await visibleInList()).toBe(false);
		await hotspot.click();
		await expect(page).toHaveURL('/id/tour/madya-mandala');
		await expect.poll(visibleInList).toBe(true);
		await page.reload();

		await expect(page.getByRole('heading', { level: 2, name: 'Madya Mandala' })).toBeVisible();
	});

	test('opens information hotspots', async ({ page }) => {
		await page.goto('/id/tour');

		const hotspot = page.getByRole('button', { name: 'Informasi gapura' });
		await expect(hotspot).toBeVisible({ timeout: 15_000 });
		await hotspot.click();

		const infoPanel = page.getByRole('region', { name: 'Informasi hotspot' });
		await expect(infoPanel).toBeVisible();
		await expect(infoPanel.getByRole('heading', { name: 'Gapura masuk' })).toBeVisible();
		await expect(infoPanel).toContainText('Gapura menjadi penanda peralihan');
	});

	test('keeps hotspot information visible in fullscreen', async ({ page }) => {
		await page.goto('/id/tour');

		await page.getByRole('button', { name: 'Informasi gapura' }).click();
		const panel = page.getByRole('region', { name: 'Informasi hotspot' });
		await expect(panel).toBeVisible();

		await page.getByRole('button', { name: 'Layar penuh' }).click();
		await expect(page.getByRole('button', { name: 'Keluar layar penuh' })).toBeVisible();
		await expect(panel).toBeVisible();
	});

	test('keeps the English tour introduction on scene links', async ({ page }) => {
		await page.goto('/en/tour/jaba-pura');
		await expect(page.locator('h1')).toHaveText('Explore Pura Batuan Kaler');
		await expect(
			page.getByText('Discover every corner of the temple complex', { exact: false })
		).toBeVisible();
	});

	test('loads a scene from a direct URL', async ({ page }) => {
		await page.goto('/id/tour/madya-mandala');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jelajahi Pura Batuan Kaler');
		await expect(page.getByRole('heading', { level: 2, name: 'Madya Mandala' })).toBeVisible();
		await expect(page.locator('canvas')).toBeVisible({ timeout: 15_000 });
	});

	test('returns 404 for an unknown scene', async ({ page }) => {
		const response = await page.goto('/id/tour/scene-tidak-ada');
		expect(response?.status()).toBe(404);
		await expect(page.getByRole('heading', { name: 'Halaman tidak ditemukan.' })).toBeVisible();
		await expect(page.getByRole('link', { name: /Kembali ke beranda/ })).toBeVisible();
	});

	test('returns an English 404 page for an unknown scene', async ({ page }) => {
		const response = await page.goto('/en/tour/scene-tidak-ada');
		expect(response?.status()).toBe(404);
		await expect(page.getByRole('heading', { name: 'Page not found.' })).toBeVisible();
	});

	test('returns 404 for an unknown locale', async ({ page }) => {
		const response = await page.goto('/fr');
		expect(response?.status()).toBe(404);
		await expect(page.getByRole('heading', { name: 'Halaman tidak ditemukan.' })).toBeVisible();
	});

	test('does not expose files outside the upload directory', async ({ page }) => {
		const response = await page.goto('/uploads/panoramas/..%2F..%2F.env');
		expect(response?.status()).toBe(404);
	});
});

test.describe('admin dashboard', () => {
	test('toggles password visibility on the login form', async ({ page }) => {
		await page.goto('/admin/login');

		const password = page.getByLabel('Password', { exact: true });
		await expect(password).toHaveAttribute('type', 'password');

		await page.getByRole('button', { name: 'Tampilkan sandi' }).click();
		await expect(password).toHaveAttribute('type', 'text');

		await page.getByRole('button', { name: 'Sembunyikan sandi' }).click();
		await expect(password).toHaveAttribute('type', 'password');
	});

	test('redirects unauthenticated visitors to the login page', async ({ page }) => {
		await page.goto('/admin/dashboard');
		await expect(page).toHaveURL(/\/admin\/login/);
		await expect(page.getByRole('heading', { name: 'Masuk ke panel admin' })).toBeVisible();
	});

	test('logs in and loads managed scenes', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');

		await loginAsAdmin(page);
		await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

		await page.goto('/admin/scenes');
		await expect(page.getByRole('heading', { name: 'Scene', exact: true })).toBeVisible();
		await expect(page.getByText('Jaba Pura').first()).toBeVisible();

		await page.goto('/admin/media');
		await expect(page.getByRole('heading', { name: 'Aset panorama' })).toBeVisible();
		await expect(page.getByText('scene-jaba.jpg').first()).toBeVisible();

		await page.goto('/admin/areas');
		await expect(page.getByRole('heading', { name: 'Area', exact: true })).toBeVisible();
		await expect(page.getByText('Jaba Pura').first()).toBeVisible();
	});

	test('shows a friendly error page for unknown admin routes', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');

		await loginAsAdmin(page);
		const response = await page.goto('/admin/halaman-tidak-ada');

		expect(response?.status()).toBe(404);
		await expect(page.getByRole('heading', { name: 'Halaman tidak ditemukan.' })).toBeVisible();
		await expect(page.getByRole('link', { name: /Ke dashboard admin/ })).toBeVisible();
	});

	test('toggles and persists admin dark mode', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');

		await loginAsAdmin(page);
		await page.getByRole('button', { name: 'Aktifkan mode gelap' }).click();
		await expect(page.locator('html')).toHaveAttribute('data-admin-theme', 'dark');

		const selectionStyle = await page.evaluate(() => {
			const target = document.querySelector('main p');
			if (!target) return null;

			const range = document.createRange();
			range.selectNodeContents(target);
			const selection = window.getSelection();
			selection?.removeAllRanges();
			selection?.addRange(range);
			const style = getComputedStyle(target, '::selection');

			return { color: style.color, background: style.backgroundColor };
		});

		expect(selectionStyle).toEqual({
			color: 'rgb(20, 24, 41)',
			background: 'rgb(242, 222, 168)'
		});

		await page.reload();
		await expect(page.locator('html')).toHaveAttribute('data-admin-theme', 'dark');
		await expect(page.getByRole('button', { name: 'Aktifkan mode terang' })).toBeVisible();
	});

	test('opens and closes the admin sidebar on mobile', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');

		await page.setViewportSize({ width: 390, height: 844 });
		await loginAsAdmin(page);

		const menuButton = page.getByRole('button', { name: 'Buka menu' });
		const sidebar = page.locator('#admin-sidebar');

		await expect(menuButton).toBeVisible();
		await expect(sidebar).toBeHidden();

		await menuButton.click();
		await expect(sidebar).toBeVisible();
		await expect(sidebar.getByRole('link', { name: 'Dashboard', exact: true })).toBeVisible();

		await sidebar.getByRole('link', { name: 'Scene', exact: true }).click();
		await expect(page).toHaveURL(/\/admin\/scenes/);
		await expect(sidebar).toBeHidden();
	});

	test('keeps page editor input while editing', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');

		await loginAsAdmin(page);
		await page.goto('/admin/pages/sejarah');
		const title = page.locator('input[name="titleId"]');
		await title.fill('Judul sementara');
		await page.waitForTimeout(250);
		await expect(title).toHaveValue('Judul sementara');
	});

	test('loads the home content editor and switches language', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');

		await loginAsAdmin(page);
		await page.goto('/admin/pages');

		await expect(page.getByRole('link', { name: 'Edit beranda' })).toBeVisible();
		await page.getByRole('link', { name: 'Edit beranda' }).click();

		await expect(page.getByRole('heading', { name: 'Beranda', exact: true })).toBeVisible();
		await expect(page.getByLabel('Baris utama judul (ID)')).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Gambar halaman' })).toBeVisible();
		await expect(page.getByLabel('Gambar hero')).toBeVisible();
		await expect(page.getByText('SEO halaman (ID)')).toBeVisible();

		await page.getByRole('button', { name: 'English' }).click();
		await expect(page.getByLabel('Baris utama judul (EN)')).toBeVisible();
		await expect(page.getByText('SEO halaman (EN)')).toBeVisible();
		await expect(page.getByLabel('Gambar pratinjau virtual tour')).toBeVisible();
	});

	test('keeps history preview and private article images out of public sessions', async ({
		request
	}) => {
		const preview = await request.get('/admin/pages/sejarah/preview', { maxRedirects: 0 });
		expect(preview.status()).toBe(303);
		expect(preview.headers().location).toContain('/admin/login');
		const missing = await request.get('/article-photo/' + crypto.randomUUID());
		expect(missing.status()).toBe(404);
	});
	test('loads the history page editor and adds an article block', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');

		await loginAsAdmin(page);
		await page.goto('/admin/pages');

		await expect(page.getByRole('heading', { name: 'Halaman', exact: true })).toBeVisible();
		await expect(page.getByText('Sejarah').first()).toBeVisible();
		await page.getByRole('link', { name: 'Ubah Sejarah' }).click();

		await expect(page.getByRole('heading', { name: 'Isi artikel', exact: true })).toBeVisible();
		await expect(page.getByRole('textbox', { name: 'Isi tulisan' })).toHaveCount(0);
		await page.getByRole('button', { name: 'Ubah judul dan pengantar' }).press('Enter');
		await expect(page.getByLabel('Judul halaman')).toBeVisible();
		await page.getByRole('button', { name: 'Tutup', exact: true }).click();
		await page.getByRole('button', { name: 'Tambah bagian' }).first().click();

		await page.getByRole('button', { name: 'Teks artikel', exact: true }).click();
		await page.getByLabel('Judul bagian').fill('Riwayat uji');
		const body = page.getByRole('textbox', { name: 'Isi tulisan' });
		await body.click();
		await page.keyboard.insertText('Paragraf pertama.');
		await page.keyboard.press('Control+a');
		await page.getByRole('button', { name: 'Tebal', exact: true }).click();
		await page.keyboard.press('Control+i');
		await page.keyboard.press('Control+u');
		await expect(body.locator('strong em u')).toHaveText('Paragraf pertama.');
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('Enter');
		await page.keyboard.insertText('Paragraf kedua.');
		await page.getByRole('button', { name: 'Sisipkan gambar' }).click();
		await page.getByLabel('Letak gambar').selectOption({ index: 1 });
		await page.getByRole('button', { name: 'Lanjutkan' }).click();
		await page
			.getByLabel('Berkas gambar')
			.setInputFiles('static/images/panoramas/scene-jaba-thumb.jpg');
		await page.getByLabel('Apa yang terlihat pada foto?').fill('Gapura uji');
		await page.getByLabel('Keterangan dan sumber foto').fill('Dokumentasi uji');
		await page.getByRole('button', { name: 'Tutup', exact: true }).click();
		await page.getByRole('button', { name: /Ubah bagian .*Gapura uji/ }).click();
		await expect(page.getByLabel('Keterangan dan sumber foto')).toHaveValue('Dokumentasi uji');
		await expect(page.getByText('Pindahkan atau hapus bagian')).toHaveCount(0);
		await expect(page.getByLabel('Pindahkan ke nomor')).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Hapus bagian' })).toBeVisible();
		await page.getByRole('button', { name: 'Pratinjau', exact: true }).click();
		const dialog = page.getByRole('dialog');
		await expect(
			dialog.locator('strong em u').filter({ hasText: 'Paragraf pertama.' })
		).toBeVisible();
		await expect(dialog.getByRole('img', { name: 'Gapura uji' })).toBeVisible();
		await expect(dialog).toHaveText(
			/Paragraf pertama\.[\s\S]*Dokumentasi uji[\s\S]*Paragraf kedua\./
		);
		await page.keyboard.press('Escape');
		await page.getByRole('button', { name: 'Tutup', exact: true }).click();
		const sourceGrip = page.getByRole('button', { name: /Ubah urutan bagian .*Gapura uji/ });
		const targetGrip = page.getByRole('button', { name: /Ubah urutan bagian .*Riwayat uji/ });
		const sourceBox = await sourceGrip.boundingBox();
		const targetBox = await targetGrip.boundingBox();
		if (!sourceBox || !targetBox) throw new Error('Grip handles not visible');
		await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
		await page.mouse.down();
		await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + 4, { steps: 6 });
		await page.mouse.up();
		const gapuraIdx = Number(
			await page.getByRole('button', { name: /Ubah bagian .*Gapura uji/ }).getAttribute('data-part')
		);
		const riwayatIdx = Number(
			await page
				.getByRole('button', { name: /Ubah bagian .*Riwayat uji/ })
				.getAttribute('data-part')
		);
		expect(gapuraIdx).toBeLessThan(riwayatIdx);
		await page.getByRole('button', { name: 'Pratinjau', exact: true }).click();
		await expect(dialog).toHaveText(
			/Dokumentasi uji[\s\S]*Paragraf pertama\.[\s\S]*Paragraf kedua\./
		);
		await page.keyboard.press('Escape');
		await expect(page.getByRole('button', { name: /Simpan perubahan|Simpan draf/ })).toBeVisible();
	});

	test('loads the visit information editor', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');

		await loginAsAdmin(page);
		await page.goto('/admin/content');

		await expect(page.getByRole('heading', { name: 'Informasi kunjungan' })).toBeVisible();
		await expect(page.getByLabel('Nama pengelola')).toBeVisible();
		await expect(page.getByLabel('Lokasi (ID)')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Simpan konten' })).toBeVisible();
	});

	test('counts hotspot categories within the search results', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');
		await loginAsAdmin(page);
		await page.goto('/admin/hotspots');
		const filters = page.getByRole('group', { name: 'Kategori hotspot' });
		const edits = page.getByRole('button', { name: 'Edit', exact: true });
		await page.getByRole('searchbox', { name: 'Cari hotspot' }).fill('jaba-pura');
		await expect(filters.getByRole('button', { name: 'Semua 3' })).toBeVisible();
		await filters.getByRole('button', { name: 'Navigasi 2' }).click();
		await expect(edits).toHaveCount(2);
		await filters.getByRole('button', { name: 'Informasi 1' }).click();
		await expect(edits).toHaveCount(1);
		await expect(page.getByText('Informasi gapura')).toBeVisible();
		await filters.getByRole('button', { name: 'Eksternal 0' }).click();
		await expect(edits).toHaveCount(0);
		await page.getByRole('button', { name: 'Tampilkan semua kategori' }).click();
		await expect(edits).toHaveCount(3);
		await expect(filters.getByRole('button', { name: 'Semua 3' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
	});

	test('lists hotspots and opens one for editing', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');

		await loginAsAdmin(page);
		await page.goto('/admin/hotspots');

		await expect(page.getByRole('heading', { name: 'Hotspot', exact: true })).toBeVisible();
		await expect(page.getByText('Informasi gapura').first()).toBeVisible();

		const search = page.getByRole('searchbox', { name: 'Cari hotspot' });
		const edits = page.getByRole('button', { name: 'Edit', exact: true });
		const total = await edits.count();
		await search.fill('  JABA-PURA  ');
		await expect(edits).toHaveCount(3);
		await expect(page.getByRole('heading', { name: 'Madya Mandala' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Utama Mandala' })).toHaveCount(0);
		await search.fill('xyz-no-hotspot');
		await expect(edits).toHaveCount(0);
		await page.getByRole('button', { name: 'Hapus pencarian' }).click();
		await expect(edits).toHaveCount(total);
		await search.fill('Gate information');
		await expect(edits).toHaveCount(1);
		await edits.click();
		await expect(page).toHaveURL(/\/admin\/scenes\/.+\/hotspots\?hotspot=/);
		const editor = page.locator('#hotspot-daftar > details[open]');
		await expect(editor.getByRole('button', { name: 'Simpan perubahan' })).toBeVisible();
		await expect(editor.locator('input:invalid')).toHaveCount(0);
		await editor.getByRole('button', { name: 'Ubah Jenis' }).click();
		await editor.getByRole('button', { name: /Titik perpindahan/ }).click();
		const picker = editor.getByRole('combobox', { name: 'Lokasi tujuan' });
		await picker.fill('mandala');
		await editor.getByRole('option', { name: 'Madya Mandala' }).click();
		await expect(picker).toHaveValue('Madya Mandala');
	});

	test('searches and selects hotspot destinations without changing the target on Escape', async ({
		page
	}) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');
		await loginAsAdmin(page);
		await page.goto('/admin/scenes');
		await page.locator('a[href*="/scenes/"][href$="/hotspots"]').first().click();

		const form = page.locator('#hotspot-baru');
		await startPoint(page, 'navigation');
		const picker = form.getByRole('combobox', { name: 'Lokasi tujuan' });
		const target = form.locator('input[name="targetSceneId"]');
		await picker.click();
		await expect(form.getByRole('option', { name: 'Jaba Pura' })).toHaveCount(0);
		await picker.fill('MANDALA');
		await expect(form.getByRole('listbox').getByRole('option')).toHaveCount(2);
		await picker.press('ArrowDown');
		await picker.press('Enter');
		await expect(picker).toHaveValue('Utama Mandala');
		const previous = await target.inputValue();
		expect(previous).not.toBe('');
		await picker.fill('xyz12345');
		await expect(form.getByRole('status')).toHaveText('Lokasi tidak ditemukan.');
		await picker.press('Escape');
		await expect(picker).toHaveValue('Utama Mandala');
		await expect(target).toHaveValue(previous);
		await picker.click();
		await form.getByRole('option', { name: 'Madya Mandala' }).click();
		await expect(picker).toHaveValue('Madya Mandala');
		await expect(target).not.toHaveValue(previous);
		await picker.click();
		await form.getByRole('option', { name: '(Tidak ada)' }).click();
		await expect(target).toHaveValue('');
	});

	test('picks scene coordinates from the panorama', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');

		await loginAsAdmin(page);
		await page.goto('/admin/scenes');
		await page.getByRole('link', { name: 'Edit' }).first().click();
		await page.getByRole('button', { name: 'Buka pemilih' }).click();

		const viewer = page.locator('[role="application"]').first();
		await expect(viewer).toBeVisible();
		await viewer.scrollIntoViewIfNeeded();
		await expect(page.locator('.coordinate-pick-marker')).toHaveCount(1);

		const box = await viewer.boundingBox();
		if (!box) throw new Error('Viewer tidak memiliki ukuran.');

		const yaw = page.getByRole('spinbutton', { name: 'Yaw', exact: true });
		await page.mouse.click(box.x + box.width * 0.75, box.y + box.height * 0.5);
		await expect(yaw).not.toHaveValue('0.00');
	});

	test('rejects a non-image panorama upload', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');

		await loginAsAdmin(page);
		await page.goto('/admin/media/upload');
		await page.locator('input[name="original"]').setInputFiles({
			name: 'not-an-image.txt',
			mimeType: 'text/plain',
			buffer: Buffer.from('not an image')
		});
		await page
			.locator('input[name="thumbnail"]')
			.setInputFiles('static/images/panoramas/scene-jaba-thumb.jpg');
		await page.getByRole('button', { name: 'Unggah aset' }).click();

		await expect(page.getByRole('alert')).toContainText('Format file original');
	});

	test('uploads, previews, and deletes a panorama asset', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');

		await loginAsAdmin(page);
		await page.goto('/admin/media');
		const initialRows = await page.getByTestId('asset-row').count();

		await page.goto('/admin/media/upload');
		await page
			.locator('input[name="original"]')
			.setInputFiles('static/images/panoramas/scene-jaba.jpg');
		await page
			.locator('input[name="thumbnail"]')
			.setInputFiles('static/images/panoramas/scene-jaba-thumb.jpg');
		await page.route('**/admin/media/upload/api', async (route) => {
			await new Promise((resolve) => setTimeout(resolve, 500));
			await route.continue();
		});
		await page.getByRole('button', { name: 'Unggah aset' }).click();

		await expect(page.getByRole('progressbar', { name: 'Progres unggah aset' })).toBeVisible();
		await expect(page).toHaveURL(/\/admin\/media\?uploaded=1$/);
		await expect(page.getByRole('status')).toContainText('berhasil diunggah');
		await expect(page.getByTestId('asset-row')).toHaveCount(initialRows + 1);
		await expect(page.getByTestId('asset-row').last()).toContainText('/uploads/panoramas/');

		await page.getByTestId('asset-row').last().getByRole('link', { name: 'Detail' }).click();
		await expect(page.getByRole('heading', { name: 'Detail aset' })).toBeVisible();
		await expect(page.locator('canvas')).toBeVisible({ timeout: 15_000 });

		const currentThumbnail = page.locator('img[alt="Thumbnail saat ini"]');
		const assetUrl = page.url();
		const originalThumbnail = await currentThumbnail.getAttribute('src');
		const photo = page.getByLabel('Foto panorama baru');
		await photo.setInputFiles('static/images/panoramas/scene-madya-thumb.jpg');
		await expect(page.getByRole('alert')).toContainText('2000 piksel');
		await page.getByRole('button', { name: 'Batal' }).click();
		await photo.setInputFiles('static/images/panoramas/scene-madya.jpg');
		await page.getByRole('button', { name: 'Ganti panorama' }).click();
		await expect(page.getByRole('status')).toContainText('Foto 360° berhasil diganti.');
		await expect(page).toHaveURL(assetUrl);
		await expect(currentThumbnail).toHaveAttribute('src', originalThumbnail ?? '');
		await photo.setInputFiles('static/images/panoramas/scene-utama.jpg');
		await page.getByLabel('Buat ulang dari foto baru').check();
		await page.getByRole('button', { name: 'Ganti panorama' }).click();
		await expect(currentThumbnail).not.toHaveAttribute('src', originalThumbnail ?? '');
		await page.reload();
		await expect(page).toHaveURL(assetUrl);
		await expect(currentThumbnail).not.toHaveAttribute('src', originalThumbnail ?? '');
		const previousThumbnail = await currentThumbnail.getAttribute('src');
		await page
			.locator('input[name="thumbnail"]')
			.setInputFiles('static/images/panoramas/scene-madya-thumb.jpg');
		await page.getByRole('button', { name: 'Simpan thumbnail' }).click();
		await expect(page.getByRole('status')).toContainText('Thumbnail panorama berhasil diperbarui.');
		await expect(currentThumbnail).not.toHaveAttribute('src', previousThumbnail ?? '');

		await page.goto('/admin/media');
		await page.getByTestId('asset-row').last().getByTestId('delete-asset').click();
		const deleteDialog = page.getByRole('dialog', { name: 'Hapus aset panorama?' });
		await expect(deleteDialog).toBeVisible();
		await deleteDialog.getByRole('button', { name: 'Batal' }).click();
		await expect(deleteDialog).toBeHidden();
		await expect(page.getByTestId('asset-row')).toHaveCount(initialRows + 1);

		await page.getByTestId('asset-row').last().getByTestId('delete-asset').click();
		await deleteDialog.getByRole('button', { name: 'Hapus', exact: true }).click();
		await expect(page.getByTestId('asset-row')).toHaveCount(initialRows);
	});

	test('creates, publishes, and deletes a scene with a hotspot', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');

		const slug = `e2e-scene-${Date.now()}`;
		const title = `E2E Scene ${Date.now()}`;
		const updatedTitle = `${title} Updated`;

		await loginAsAdmin(page);
		await page.goto('/admin/scenes/new');

		await page.getByLabel('Slug').fill(slug);
		await page.getByLabel('Area').selectOption({ index: 1 });
		await page.getByLabel('Aset panorama').selectOption({ index: 1 });
		await page.getByLabel('Judul').fill(title);
		await page.getByLabel('Deskripsi').fill('Scene untuk pengujian otomatis.');
		await page.getByLabel('Title').fill(title);
		await page.getByLabel('Description').fill('Scene created by the automated test.');
		await page.getByRole('button', { name: 'Simpan scene' }).click();

		await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();

		await page.getByLabel('Judul').fill(updatedTitle);
		await page.getByRole('button', { name: 'Simpan perubahan' }).click();
		await expect(page.getByRole('heading', { level: 1, name: updatedTitle })).toBeVisible();

		await page.getByRole('link', { name: 'Kelola hotspot' }).click();

		await startPoint(page, 'information');
		const form = page.locator('#hotspot-baru');
		await form.getByRole('button', { name: 'Periksa titik' }).click();
		await expect(form.getByRole('alert')).toContainText('Isi nama');
		await form.getByLabel('Nama titik di foto').fill('E2E Info');
		await form.getByLabel('Nama objek').fill('E2E Information');
		await form
			.getByLabel('Keterangan', { exact: true })
			.fill('Informasi untuk pengujian otomatis.');
		await form.getByRole('button', { name: 'Periksa titik' }).click();
		await form.getByRole('button', { name: 'Ubah Detail' }).click();
		await expect(form.getByLabel('Nama objek')).toHaveValue('E2E Information');
		await form.getByRole('button', { name: 'Periksa titik' }).click();
		await form.getByRole('button', { name: 'Simpan titik' }).click();
		await expect(page.locator('#hotspot-daftar summary')).toContainText('E2E Info');
		await page.getByRole('link', { name: 'Kembali ke lokasi' }).click();
		await page.getByRole('button', { name: 'Publikasikan' }).click();
		await expect(page.getByRole('link', { name: 'Lihat di situs' })).toBeVisible();

		await page.getByRole('button', { name: 'Hapus scene' }).click();
		const sceneDialog = page.getByRole('dialog', { name: 'Hapus scene?' });
		await expect(sceneDialog).toBeVisible();
		await sceneDialog.getByRole('button', { name: 'Hapus', exact: true }).click();

		await expect(page).toHaveURL(/\/admin\/scenes$/);
		await expect(page.getByText(slug)).toHaveCount(0);
	});

	test('creates, edits, and deletes an area', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');

		const slug = `e2e-area-${Date.now()}`;
		const title = `E2E Area ${Date.now()}`;

		await loginAsAdmin(page);
		await page.goto('/admin/areas/new');

		await page.getByLabel('Slug').fill(slug);
		await page.getByLabel('Judul area', { exact: true }).fill(title);
		await page.getByLabel('Deskripsi', { exact: true }).fill('Area untuk pengujian otomatis.');
		await page.getByRole('button', { name: 'Buat area' }).click();

		await expect(page).toHaveURL(/\/admin\/areas\/[0-9a-f-]+/);
		await expect(page.getByRole('status')).toContainText('Area berhasil disimpan.');

		await page.getByLabel('Judul area', { exact: true }).fill(`${title} Diperbarui`);
		await page.getByRole('button', { name: 'Simpan area' }).click();
		await expect(page.getByRole('status')).toContainText('Area berhasil disimpan.');

		await page.goto('/admin/areas');
		await page.getByPlaceholder('Nama area atau slug').fill(slug);
		await page.getByRole('combobox', { name: 'Publikasi' }).selectOption('published');
		await expect(page.getByText('Tidak ada area yang cocok.')).toBeVisible();
		await page.getByRole('combobox', { name: 'Publikasi' }).selectOption('draft');
		const card = page.getByRole('article').filter({ hasText: slug });
		await expect(card).toContainText(`${title} Diperbarui`);
		await card.getByRole('link', { name: /Edit/ }).click();
		await page.getByRole('button', { name: 'Hapus area' }).click();
		const areaDialog = page.getByRole('dialog', { name: 'Hapus area ini?' });
		await expect(areaDialog).toBeVisible();
		await areaDialog.getByRole('button', { name: 'Hapus', exact: true }).click();

		await expect(page).toHaveURL(/\/admin\/areas$/);
		await expect(page.getByText(`${title} Diperbarui`)).toHaveCount(0);
	});

	test('uploads, publishes, and deletes a gallery photo', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');

		const title = `E2E Gallery ${Date.now()}`;

		await loginAsAdmin(page);
		await page.goto('/admin/gallery/new');

		await page
			.locator('input[name="image"]')
			.setInputFiles('static/images/panoramas/scene-jaba-thumb.jpg');
		await page.getByLabel('Status').selectOption('published');
		await page.getByLabel('Judul foto', { exact: true }).fill(title);
		await page.getByLabel('Keterangan', { exact: true }).fill('Foto untuk pengujian otomatis.');
		await page.getByLabel('Judul foto (EN)').fill(title);
		await page.getByLabel('Keterangan (EN)').fill('Gallery photo created by the test.');
		await page.getByRole('button', { name: 'Simpan foto' }).click();

		await expect(page).toHaveURL(/\/admin\/gallery\/[0-9a-f-]+/);
		await expect(page.getByRole('status')).toContainText('Foto galeri berhasil disimpan.');

		await page.goto('/id/galeri');
		await expect(page.getByText(title).first()).toBeVisible();
		await expect(page.getByRole('img', { name: title })).toBeVisible();

		await page.goto('/admin/gallery');
		await page.getByRole('link', { name: 'Edit' }).first().click();
		await page.getByRole('button', { name: 'Hapus foto' }).click();
		const galleryDialog = page.getByRole('dialog', { name: 'Hapus foto ini?' });
		await expect(galleryDialog).toBeVisible();
		await galleryDialog.getByRole('button', { name: 'Hapus', exact: true }).click();

		await expect(page).toHaveURL(/\/admin\/gallery$/);
		await expect(page.getByText(title)).toHaveCount(0);
	});

	test('downloads a database backup from account settings', async ({ page }) => {
		test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');
		test.skip(!hasPgDump(), 'pg_dump is not installed.');

		await loginAsAdmin(page);
		await page.goto('/admin/settings');

		const [download] = await Promise.all([
			page.waitForEvent('download'),
			page.getByRole('link', { name: 'Unduh backup database' }).click()
		]);

		expect(download.suggestedFilename()).toMatch(/^batuankaler-database-.*\.dump$/);

		const filePath = await download.path();
		expect(filePath).toBeTruthy();

		const buffer = readFileSync(filePath!);
		expect(buffer.subarray(0, 5).toString()).toBe('PGDMP');
	});
});

test.describe('shared hotspot content', () => {
	test.skip(!adminEmail || !adminPassword, 'Admin credentials are not configured.');
	const source = '/admin/scenes/c0000000-0000-4000-8000-000000000001/hotspots';
	const destination = '/admin/scenes/c0000000-0000-4000-8000-000000000003/hotspots';

	async function removePoint(page: Page, label: string): Promise<void> {
		const item = page.locator('#hotspot-daftar details').filter({ hasText: label });
		await item.locator('summary').click();
		await item.getByRole('button', { name: 'Hapus titik' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Hapus', exact: true }).click();
		await expect(item).toHaveCount(0);
	}

	test('reviews a hotspot on a narrow screen and keeps the chosen position', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await loginAsAdmin(page);
		await page.goto(source);
		const form = page.locator('#hotspot-baru');
		await form.getByText('Atur posisi secara manual').click();
		await form.locator('[name=yaw]').fill('35');
		await form.getByText('Gunakan posisi ini').click();
		await form.getByRole('button', { name: 'Lanjutkan' }).click();
		await form.getByRole('button', { name: /Titik perpindahan/ }).click();
		await form.getByRole('button', { name: 'Periksa titik' }).click();
		await expect(form.getByRole('alert')).toContainText('Pilih lokasi tujuan');
		await form.getByRole('combobox', { name: 'Lokasi tujuan' }).click();
		const target = form.getByRole('option', { name: 'Madya Mandala' });
		await expect(target.locator('img')).toBeVisible();
		await target.click();
		await form.getByRole('button', { name: 'Periksa titik' }).click();
		await expect(form.getByText('Menuju Madya Mandala', { exact: true })).toBeVisible();
		await expect(form.locator('[name=yaw]')).toHaveValue('35');
		await form.getByLabel('Tampilkan kepada pengunjung').uncheck();
		await expect(form.locator('[name=isActive]')).toHaveCount(0);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			390
		);
		await form.getByRole('button', { name: 'Ubah Posisi' }).click();
		await expect(form.locator('.coordinate-pick-marker')).toHaveCount(1);
	});

	test('shares information across two scenes and keeps independent labels', async ({ page }) => {
		await loginAsAdmin(page);
		const title = 'Bale Gong ' + Date.now();
		const form = page.locator('#hotspot-baru');
		await page.goto(source);
		await startPoint(page, 'information');
		await form.getByText('Pengaturan lanjutan', { exact: true }).click();
		for (const name of ['labelId', 'titleId', 'bodyId', 'labelEn', 'titleEn', 'bodyEn']) {
			await form
				.locator('[name="' + name + '"]')
				.fill(name === 'labelId' ? title + ' kiri' : title);
		}
		await form.getByRole('button', { name: 'Periksa titik' }).click();
		await form.getByRole('button', { name: 'Simpan titik' }).click();
		await expect(page.locator('summary').filter({ hasText: title + ' kiri' })).toBeVisible();
		await page.goto(destination);
		await startPoint(page, 'information');
		await form.getByRole('combobox', { name: 'Sumber informasi' }).fill(title);
		await form.getByRole('option', { name: new RegExp(title) }).click();
		await form.locator('[name=labelId]').fill(title + ' depan');
		await form.getByRole('button', { name: 'Periksa titik' }).click();
		await form.getByRole('button', { name: 'Simpan titik' }).click();
		await expect(page.locator('summary').filter({ hasText: title + ' depan' })).toBeVisible();
		await page.goto('/admin/information');
		const point = page.locator('details').filter({ hasText: title });
		await expect(point.locator('summary')).toContainText('2 titik');
		await point.locator('summary').click();
		const id = await point.locator('input[name=id]').inputValue();
		const blocked = await page.request.post('/admin/information?/delete', {
			headers: {
				origin: new URL(page.url()).origin,
				accept: 'application/json',
				'x-sveltekit-action': 'true'
			},
			form: { id }
		});
		expect(blocked.status()).toBe(409);
		await point.locator('[name=bodyId]').fill(title + ' bersama');
		await point.getByRole('button', { name: 'Simpan informasi' }).click();
		await expect(page.getByRole('status')).toContainText('berhasil');
		for (const [slug, label] of [
			['jaba-pura', 'kiri'],
			['utama-mandala', 'depan']
		]) {
			await page.goto('/id/tour/' + slug);
			await page.getByRole('button', { name: title + ' ' + label }).click();
			await expect(page.getByText(title + ' bersama')).toBeVisible();
		}
		await page.goto(source);
		await removePoint(page, title + ' kiri');
		await page.goto('/admin/information');
		await expect(point.locator('summary')).toContainText('1 titik');
		await page.goto(destination);
		await removePoint(page, title + ' depan');
		await page.goto('/admin/information');
		await point.locator('summary').click();
		await point.getByRole('button', { name: 'Hapus informasi' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Hapus', exact: true }).click();
		await expect(point).toHaveCount(0);
	});

	test('copies navigation, sets arrival direction and creates one independent return', async ({
		page
	}) => {
		await loginAsAdmin(page);
		const form = page.locator('#hotspot-baru');
		const label = 'Rute uji ' + Date.now();
		await page.goto(source);
		await startPoint(page, 'navigation');
		await form.getByText('Gunakan titik perpindahan yang sudah ada').click();
		await form
			.getByRole('combobox', { name: 'Salin dari hotspot navigasi' })
			.fill('Menuju Utama Mandala');
		await form
			.getByRole('option', { name: /Menuju Utama Mandala.*Madya Mandala → Utama Mandala/ })
			.first()
			.click();
		await expect(form.getByRole('combobox', { name: 'Lokasi tujuan' })).toHaveValue(
			'Utama Mandala'
		);
		await expect(form.locator('[name=labelId]')).toHaveValue('Menuju Utama Mandala');
		await form.locator('[name=labelId]').fill(label);
		await form.getByText('Pengaturan lanjutan', { exact: true }).click();
		await form.locator('[name=customArrival]').check();
		await form.getByRole('button', { name: /Pilih arah saat tiba/ }).click();
		await expect(form.locator('canvas')).toBeVisible({ timeout: 15000 });
		await form.locator('[name=arrivalYaw]').fill('75');
		await form.locator('[name=arrivalPitch]').fill('-10');
		await form.locator('[name=createReturn]').check();
		await form.locator('[name=returnYaw]').fill('75');
		await form.locator('[name=returnPitch]').fill('-10');
		await form.getByRole('button', { name: 'Periksa titik' }).click();
		const payload = await form.locator('form').evaluate((element) => {
			if (!(element instanceof HTMLFormElement)) throw new Error('Missing hotspot form');
			return Object.fromEntries(
				[...new FormData(element)].map(([key, value]) => [key, String(value)])
			);
		});
		const headers = {
			origin: new URL(page.url()).origin,
			accept: 'application/json',
			'x-sveltekit-action': 'true'
		};
		// An unknown placement fails after the reverse insert. The next create must still succeed.
		const missing = await page.request.post(source + '?/update', {
			headers,
			form: { ...payload, hotspotId: crypto.randomUUID() }
		});
		expect(missing.status()).toBe(404);
		await form.getByRole('button', { name: 'Simpan titik' }).click();
		await expect(page.locator('summary').filter({ hasText: label })).toBeVisible();
		const duplicate = await page.request.post(source + '?/create', { headers, form: payload });
		expect(duplicate.status()).toBe(409);
		await page.goto('/id/tour/jaba-pura');
		await page.getByRole('button', { name: label }).click();
		await expect(page).toHaveURL(/utama-mandala$/);
		const back = page.getByRole('button', { name: 'Kembali ke Jaba Pura' });
		await expect(back).toBeVisible();
		await back.click();
		await expect(page).toHaveURL(/jaba-pura$/);
		await page.goto(source);
		await removePoint(page, label);
		await page.goto(destination);
		await removePoint(page, 'Kembali ke Jaba Pura');
	});
});
