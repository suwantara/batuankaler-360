import type { SitePageAdmin } from './types/site-page.ts';
import type { Locale } from './i18n/locales.ts';

type Version = SitePageAdmin & { photos: Record<string, string | null> };

// Copies have new UUIDs. Match the content, including the actual photo, in reading order.
export function historyLines(page: Version, lang: Locale): string[] {
	return page.blocks.map((block) =>
		JSON.stringify([
			block.type,
			block.translations[lang].heading,
			block.translations[lang].body,
			page.photos[block.id]
		])
	);
}

export function compareLines(
	left: string[],
	right: string[]
): { left: Set<number>; right: Set<number> } {
	const rows = Array.from({ length: left.length + 1 }, () => new Uint16Array(right.length + 1));
	for (let i = left.length - 1; i >= 0; i--) {
		for (let j = right.length - 1; j >= 0; j--) {
			rows[i][j] =
				left[i] === right[j] ? rows[i + 1][j + 1] + 1 : Math.max(rows[i + 1][j], rows[i][j + 1]);
		}
	}
	const changes = { left: new Set<number>(), right: new Set<number>() };
	let i = 0,
		j = 0;
	while (i < left.length || j < right.length) {
		if (i < left.length && j < right.length && left[i] === right[j]) {
			i++;
			j++;
		} else if (j === right.length || (i < left.length && rows[i + 1][j] >= rows[i][j + 1]))
			changes.left.add(i++);
		else changes.right.add(j++);
	}
	return changes;
}
