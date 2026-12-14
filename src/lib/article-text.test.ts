import { describe, expect, it } from 'vitest';
import { articleBlocks, articleText, encodeBlocks, validArticleBody } from './article-text.ts';
import { sitePageBlockFormSchema } from './schemas/site-page.ts';

describe('article formatting', () => {
	it('keeps legacy paragraphs, line breaks and literal markup as text', () => {
		const body = 'Naskah <em>lama</em>\nBaris dua\n\nParagraf kedua';
		const blocks = articleBlocks(body);
		expect(blocks).toHaveLength(2);
		expect(encodeBlocks(blocks)).toBe(body);
	});
	it('keeps formatting and list order when a photo splits two blocks', () => {
		const text = {
			type: 'text',
			text: 'Canggi',
			marks: [
				{ type: 'bold' },
				{ type: 'italic' },
				{ type: 'underline' },
				{ type: 'link', attrs: { href: 'https://example.org/' } }
			]
		};
		const p = { type: 'paragraph', content: [text] };
		const list = {
			type: 'orderedList',
			attrs: { start: 3 },
			content: [{ type: 'listItem', content: [p] }]
		};
		const body = encodeBlocks([p, list]);
		const parts = articleBlocks(body);
		expect(articleText(body)).toBe('Canggi\n\nCanggi');
		expect(articleBlocks(encodeBlocks(parts.slice(0, 1)))).toEqual([p]);
		expect(articleBlocks(encodeBlocks(parts.slice(1)))).toEqual([list]);
		expect(
			sitePageBlockFormSchema.safeParse({ type: 'paragraph', bodyId: body, bodyEn: body }).success
		).toBe(true);
	});
	it.each([
		'javascript:alert(1)',
		'data:text/html,test',
		'//example.org',
		'https://me:secret@example.org'
	])('rejects unsafe links %s', (href) => {
		const body = encodeBlocks([
			{
				type: 'paragraph',
				content: [{ type: 'text', text: 'Arsip', marks: [{ type: 'link', attrs: { href } }] }]
			}
		]);
		expect(sitePageBlockFormSchema.safeParse({ type: 'paragraph', bodyId: body }).success).toBe(
			false
		);
	});
	it('rejects invalid nodes, empty documents and too much visible text', () => {
		expect(validArticleBody('bk-rich-v1:[{"type":"script"}]')).toBe(false);
		expect(validArticleBody('bk-rich-v1:[{"type":"paragraph"}]')).toBe(false);
		expect(validArticleBody('x'.repeat(20001))).toBe(false);
	});
});
