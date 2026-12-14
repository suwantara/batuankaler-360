import { expect, test } from 'vitest';
import { compareLines } from './history-diff.ts';
import { restoreSchema, historyQuery } from './schemas/history.ts';

test('aligns inserted sections without marking every later section as changed', () => {
	expect(compareLines(['a', 'b'], ['a', 'photo', 'b'])).toEqual({
		left: new Set(),
		right: new Set([1])
	});
	expect(compareLines(['a', 'a', 'b'], ['a', 'c'])).toEqual({
		left: new Set([1, 2]),
		right: new Set([1])
	});
	expect(compareLines([], [])).toEqual({ left: new Set(), right: new Set() });
});
test('requires both page IDs and the expected timestamp on restore', () => {
	expect(
		restoreSchema.safeParse({ source: crypto.randomUUID(), current: crypto.randomUUID() }).success
	).toBe(false);
	expect(historyQuery.safeParse({ version: 'panduan' }).success).toBe(false);
});
