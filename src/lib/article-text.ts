import { z } from 'zod';
import type { JSONContent } from '@tiptap/core';

// Plain text remains readable without migration. Only structured content needs a version tag.
const prefix = 'bk-rich-v1:';
export function articleUrl(value: string): boolean {
	try {
		const url = new URL(value);
		return /^https?:\/\//i.test(value) && !/\s/.test(value) && !url.username && !url.password;
	} catch {
		return false;
	}
}
const mark = z.union([
	z.object({ type: z.enum(['bold', 'italic', 'underline']) }),
	z.object({
		type: z.literal('link'),
		attrs: z.object({ href: z.string().max(2048).refine(articleUrl) })
	})
]);
const nodeSchema = z.object({
	type: z.enum(['paragraph', 'text', 'hardBreak', 'orderedList', 'bulletList', 'listItem']),
	marks: z.array(mark).max(4).optional(),
	attrs: z.object({ start: z.number().int().nonnegative().optional() }).optional(),
	text: z.string().min(1).optional(),
	content: z.array(z.unknown()).optional()
});
function readNode(value: unknown, depth = 0): JSONContent {
	if (depth > 24) throw new Error('Daftar terlalu dalam.');
	const { type, marks, attrs, text, content } = nodeSchema.parse(value);
	if (type === 'text' || type === 'hardBreak') {
		if (content || (type === 'text') !== !!text) throw new Error('Teks tidak valid.');
		return { type, text, marks };
	}
	const children = (content ?? []).map((child) => readNode(child, depth + 1));
	if (type === 'paragraph') {
		if (children.some((c) => c.type !== 'text' && c.type !== 'hardBreak'))
			throw new Error('Paragraf tidak valid.');
	} else if (type === 'listItem') {
		if (children[0]?.type !== 'paragraph' || !children.every(isBlock))
			throw new Error('Butir tidak valid.');
	} else if (!children.length || children.some((c) => c.type !== 'listItem'))
		throw new Error('Daftar tidak valid.');
	return { type, content: children, attrs: type === 'orderedList' ? attrs : undefined };
}
function isBlock(node: JSONContent): boolean {
	return node.type === 'paragraph' || node.type === 'orderedList' || node.type === 'bulletList';
}
function parseRich(value: string): JSONContent[] {
	const data: unknown = JSON.parse(value.slice(prefix.length));
	const blocks = z
		.array(z.unknown())
		.min(1)
		.parse(data)
		.map((item) => readNode(item));
	if (!blocks.every(isBlock)) throw new Error('Bagian artikel tidak valid.');
	return blocks;
}
export function articleBlocks(value: string): JSONContent[] {
	if (value.startsWith(prefix)) {
		try {
			return parseRich(value);
		} catch {
			/* Preserve legacy text that happens to start with the tag. */
		}
	}
	return value
		.trim()
		.split(/\r?\n\s*\n/)
		.filter(Boolean)
		.map((p) => ({
			type: 'paragraph',
			content: p
				.split(/\r?\n/)
				.flatMap((text, i) => [
					...(i ? [{ type: 'hardBreak' }] : []),
					...(text ? [{ type: 'text', text }] : [])
				])
		}));
}
export function blockText(node: JSONContent): string {
	return (
		node.text ??
		(node.type === 'hardBreak'
			? '\n'
			: (node.content ?? []).map(blockText).join(node.type === 'paragraph' ? '' : '\n'))
	);
}
export function articleText(value: string): string {
	return value.startsWith(prefix) ? articleBlocks(value).map(blockText).join('\n\n') : value;
}
export function encodeBlocks(blocks: JSONContent[]): string {
	const plain = blocks.map(blockText).join('\n\n');
	if (!plain.trim()) return '';
	if (
		!plain.startsWith(prefix) &&
		blocks.every((b) => b.type === 'paragraph' && !b.content?.some((c) => c.marks?.length))
	)
		return plain;
	return prefix + JSON.stringify(blocks);
}
export function validArticleBody(value: string): boolean {
	if (!value.startsWith(prefix)) return value.length <= 20000;
	try {
		const text = parseRich(value).map(blockText).join('\n\n');
		return !!text.trim() && text.length <= 20000;
	} catch {
		return false;
	}
}
