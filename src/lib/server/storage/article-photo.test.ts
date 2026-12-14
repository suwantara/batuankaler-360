import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ValidationError } from '#lib/server/errors.ts';
import { articleImageMime, encodeArticlePhoto } from './index.ts';

describe('article photos', () => {
	const bytes = new Uint8Array(readFileSync('static/images/panoramas/scene-jaba-thumb.jpg'));

	it('preserves a JPEG and detects its content type when serving it', async () => {
		const photo = new File([bytes], 'gapura.jpg', { type: 'image/jpeg' });
		const decoded = Buffer.from(await encodeArticlePhoto(photo), 'base64');
		expect(decoded.equals(bytes)).toBe(true);
		expect(articleImageMime(decoded)).toBe('image/jpeg');
	});

	it('rejects invalid content and mismatched extensions or MIME types', async () => {
		for (const photo of [
			new File(['invalid'], 'gapura.jpg', { type: 'image/jpeg' }),
			new File([bytes], 'gapura.png', { type: 'image/jpeg' }),
			new File([bytes], 'gapura.webp', { type: 'image/webp' })
		]) {
			await expect(encodeArticlePhoto(photo)).rejects.toBeInstanceOf(ValidationError);
		}
	});
});
