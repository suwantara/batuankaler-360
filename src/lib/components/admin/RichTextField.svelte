<script lang="ts">
	import { onMount } from 'svelte';
	import { Editor } from '@tiptap/core';
	import StarterKit from '@tiptap/starter-kit';
	import { articleBlocks, articleUrl, encodeBlocks } from '#lib/article-text.ts';

	let {
		label,
		value = $bindable(''),
		disabled = false
	}: { label: string; value: string; disabled?: boolean } = $props();
	let host: HTMLDivElement;
	let editor = $state.raw<Editor>();
	let linkDialog: HTMLDialogElement;
	let url = $state('');
	let linkError = $state('');
	let active = $state<string[]>([]);
	let undo = $state(false);
	let redo = $state(false);
	const tools = [
		['bold', 'Tebal', 'Ctrl+B', 'B'],
		['italic', 'Miring', 'Ctrl+I', 'I'],
		['underline', 'Garis bawah', 'Ctrl+U', 'U'],
		[
			'link',
			'Tautan',
			'Ctrl+K',
			'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2'
		],
		['bulletList', 'Daftar poin', '', 'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1'],
		[
			'orderedList',
			'Daftar bernomor',
			'',
			'M10 6h11M10 12h11M10 18h11M3 4l2-1v6M3 15a2 2 0 1 1 3 1.5L3 20h4'
		],
		['clear', 'Hapus format', '', 'M4 5h14M11 5l-4 14M15 14l6 6m0-6-6 6'],
		['undo', 'Urungkan', 'Ctrl+Z', 'M9 5 3 11l6 6M3 11h11q7 0 7 8'],
		['redo', 'Ulangi', 'Ctrl+Shift+Z', 'M15 5l6 6-6 6M21 11H10q-7 0-7 8']
	];
	function update(e: Editor): void {
		active = tools
			.slice(0, 6)
			.map(([key]) => key)
			.filter((key) => e.isActive(key));
		undo = e.can().undo();
		redo = e.can().redo();
	}
	onMount(() => {
		const content = articleBlocks(value);
		const instance = new Editor({
			element: host,
			extensions: [
				StarterKit.configure({
					blockquote: false,
					code: false,
					codeBlock: false,
					heading: false,
					horizontalRule: false,
					strike: false,
					trailingNode: false,
					link: { openOnClick: false, defaultProtocol: 'https', isAllowedUri: articleUrl }
				})
			],
			content: { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] },
			editorProps: {
				attributes: {
					role: 'textbox',
					'aria-label': label,
					'aria-multiline': 'true',
					class: 'min-h-44 p-3 outline-none wrap-anywhere'
				},
				handleKeyDown: (_, event) => {
					if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
						openLink();
						return true;
					}
					return false;
				}
			},
			onUpdate: ({ editor: e }) => {
				value = encodeBlocks(e.getJSON().content ?? []);
			},
			onTransaction: ({ editor: e }) => update(e)
		});
		editor = instance;
		update(instance);
		return () => instance.destroy();
	});
	$effect(() => {
		if (editor && editor.isEditable === disabled) editor.setEditable(!disabled, false);
	});
	function openLink(): void {
		if (!editor) return;
		const href: unknown = editor.getAttributes('link').href;
		url = typeof href === 'string' ? href : '';
		linkError = '';
		linkDialog.showModal();
	}
	function applyLink(remove = false): void {
		if (!editor) return;
		const href = url.trim();
		if (!remove && (!articleUrl(href) || href.length > 2048)) {
			linkError = 'Gunakan alamat lengkap yang diawali https:// atau http://.';
			return;
		}
		linkDialog.close();
		const chain = editor.chain().focus().extendMarkRange('link');
		if (remove) chain.unsetLink().run();
		else if (editor.state.selection.empty && !editor.isActive('link')) {
			chain
				.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] })
				.run();
		} else chain.setLink({ href }).run();
	}
	function run(key: string): void {
		if (!editor) return;
		const chain = editor.chain().focus();
		switch (key) {
			case 'bold':
				chain.toggleBold().run();
				break;
			case 'italic':
				chain.toggleItalic().run();
				break;
			case 'underline':
				chain.toggleUnderline().run();
				break;
			case 'bulletList':
				chain.toggleBulletList().run();
				break;
			case 'orderedList':
				chain.toggleOrderedList().run();
				break;
			case 'clear':
				chain.unsetAllMarks().clearNodes().run();
				break;
			case 'undo':
				chain.undo().run();
				break;
			case 'redo':
				chain.redo().run();
				break;
			case 'link':
				openLink();
				break;
		}
	}
</script>

<div class="min-w-0">
	<span class="field-label">{label}</span>
	<div class="field-input rich-field">
		<div
			role="group"
			aria-label={'Format ' + label}
			class="toolbar flex flex-wrap items-center gap-0.5 border-b border-line/20 bg-sand p-1"
		>
			{#each tools as [key, name, shortcut, icon], i (key)}
				<button
					type="button"
					aria-label={name}
					title={shortcut ? name + ' (' + shortcut + ')' : name}
					aria-pressed={i < 6 ? active.includes(key) : undefined}
					disabled={!editor || (key === 'undo' && !undo) || (key === 'redo' && !redo)}
					class="tool flex size-9 items-center justify-center rounded text-heading hover:bg-gold/20 disabled:opacity-40"
					onmousedown={(event) => event.preventDefault()}
					onclick={() => run(key)}
				>
					{#if i < 3}<span
							class="font-serif text-lg"
							class:font-bold={i === 0}
							class:italic={i === 1}
							class:underline={i === 2}>{icon}</span
						>
					{:else}<svg
							width="18"
							height="18"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"><path d={icon} /></svg
						>{/if}
				</button>
			{/each}
		</div>
		<div bind:this={host}></div>
	</div>
	<span class="field-help">Pilih teks untuk mengatur format. Tekan Enter untuk paragraf baru.</span>
</div>
<dialog
	bind:this={linkDialog}
	aria-label="Tautan artikel"
	class="m-auto w-[min(92vw,26rem)] rounded-lg bg-paper p-5 text-body backdrop:bg-black/60"
>
	<label class="field-label"
		>Alamat tautan<input
			type="text"
			inputmode="url"
			placeholder="https://"
			class="field-input"
			bind:value={url}
			onkeydown={(event) => {
				if (event.key === 'Enter') {
					event.preventDefault();
					applyLink();
				}
			}}
		/></label
	>
	{#if linkError}<p role="alert" class="field-error">{linkError}</p>{/if}
	<div class="mt-4 flex flex-wrap gap-2">
		<button type="button" class="btn btn--primary btn--sm" onclick={() => applyLink()}
			>Terapkan</button
		>
		<button type="button" class="btn btn--outline btn--sm" onclick={() => linkDialog.close()}
			>Batal</button
		>
		{#if active.includes('link')}<button
				type="button"
				class="text-sm underline"
				onclick={() => applyLink(true)}>Hapus tautan</button
			>{/if}
	</div>
</dialog>

<style>
	.rich-field {
		container-type: inline-size;
		padding: 0;
		overflow: hidden;
		line-height: 1.7;
	}
	.rich-field:focus-within {
		outline: 2px solid var(--color-gold-dark);
		outline-offset: 2px;
	}
	.tool[aria-pressed='true'] {
		background: var(--color-heading);
		color: var(--color-paper);
	}
	.rich-field :global(.tiptap > * + *) {
		margin-top: 1rem;
	}
	.rich-field :global(ul) {
		list-style: disc;
		padding-left: 1.5rem;
	}
	.rich-field :global(ol) {
		list-style: decimal;
		padding-left: 1.5rem;
	}
	.rich-field :global(a) {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	@container (width < 355px) {
		.toolbar {
			display: grid;
			grid-template-columns: repeat(9, minmax(0, 1fr));
		}
		.tool {
			width: 100%;
			height: 2.5rem;
		}
	}
	@container (width < 300px) {
		.toolbar {
			grid-template-columns: repeat(5, minmax(0, 1fr));
		}
	}
</style>
