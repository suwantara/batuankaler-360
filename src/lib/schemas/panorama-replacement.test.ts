import { expect, it } from 'vitest';
import { replacementSchema } from './panorama-replacement.ts';

const file = new File(['image'], 'image.jpg', { type: 'image/jpeg' });
const input = {
	id: 'b0000000-0000-4000-8000-000000000001',
	original: file,
	preview: file,
	mode: 'keep'
};

it('requires a new thumbnail only when regenerating', () => {
	expect(replacementSchema.safeParse(input).success).toBe(true);
	expect(replacementSchema.safeParse({ ...input, thumbnail: file }).success).toBe(false);
	expect(replacementSchema.safeParse({ ...input, mode: 'regenerate' }).success).toBe(false);
	expect(
		replacementSchema.safeParse({ ...input, mode: 'regenerate', thumbnail: file }).success
	).toBe(true);
});

it('rejects invalid replacement metadata', () => {
	for (const change of [
		{ id: 'invalid' },
		{ mode: 'invalid' },
		{ preview: undefined },
		{ original: new File([], 'empty.jpg', { type: 'image/jpeg' }) },
		{ original: new File(['text'], 'bad.txt', { type: 'text/plain' }) }
	]) {
		expect(replacementSchema.safeParse({ ...input, ...change }).success).toBe(false);
	}
});
