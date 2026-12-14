<script lang="ts">
	import type { JSONContent } from '@tiptap/core';
	import { articleBlocks } from '#lib/article-text.ts';
	let { value }: { value: string } = $props();
</script>

{#snippet inline(node: JSONContent, i: number)}
	{@const mark = node.marks?.[i]}
	{#if mark?.type === 'bold'}<strong>{@render inline(node, i + 1)}</strong>
	{:else if mark?.type === 'italic'}<em>{@render inline(node, i + 1)}</em>
	{:else if mark?.type === 'underline'}<u>{@render inline(node, i + 1)}</u>
	{:else if mark?.type === 'link'}<a
			href={mark.attrs?.href}
			target="_blank"
			rel="noopener noreferrer"
			class="underline underline-offset-4">{@render inline(node, i + 1)}</a
		>
	{:else if node.type === 'hardBreak'}<br />
	{:else}{node.text}{/if}
{/snippet}
{#snippet nodes(items: JSONContent[])}
	{#each items as node, i (i)}
		{#if node.type === 'paragraph'}<p>
				{#each node.content ?? [] as child, j (j)}{@render inline(child, 0)}{/each}
			</p>
		{:else if node.type === 'orderedList'}<ol
				start={node.attrs?.start ?? 1}
				class="list-decimal pl-6"
			>
				{@render nodes(node.content ?? [])}
			</ol>
		{:else if node.type === 'bulletList'}<ul class="list-disc pl-6">
				{@render nodes(node.content ?? [])}
			</ul>
		{:else if node.type === 'listItem'}<li>{@render nodes(node.content ?? [])}</li>{/if}
	{/each}
{/snippet}
<div class="space-y-4 wrap-anywhere whitespace-pre-wrap">{@render nodes(articleBlocks(value))}</div>
