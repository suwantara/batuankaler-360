import { test, expect } from '@playwright/test';

test('public motion respects changes to the reduced motion preference', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/id');
	const hero = page.locator('.hero-copy h1 span').first();
	const preview = page.locator('[data-parallax]');
	await expect(hero).toHaveCSS('animation-name', 'none');
	await expect(preview).toHaveCSS('transform', 'none');
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await expect(hero).toHaveCSS('animation-name', 'reveal-line');
	await expect(preview).not.toHaveCSS('transform', 'none');
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect(preview).toHaveCSS('transform', 'none');
	await expect(page.locator('[data-reveal]').last()).toHaveCSS('opacity', '1');
});

test('mobile tour opens hotspot information with reduced motion', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/id/tour');
	await page.getByRole('button', { name: 'Informasi gapura' }).click();
	await expect(page.getByRole('region', { name: 'Informasi hotspot' })).toBeVisible();
});
