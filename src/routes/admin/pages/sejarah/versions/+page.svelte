<script lang="ts">
	import { resolve } from '$app/paths';
	import { compareLines, historyLines } from '#lib/history-diff.ts';
	import ArticleText from '#lib/components/public/ArticleText.svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let lang = $state<'id' | 'en'>('id');
	let confirm = $state<HTMLDialogElement>();

	const labels = { archive: 'Arsip', draft: 'Draf', live: 'Tayang' };
	const types = {
		section: 'Bagian',
		paragraph: 'Paragraf',
		source: 'Sumber',
		quote: 'Kutipan',
		photo: 'Foto',
		editor: 'Catatan internal'
	};
	const date = new Intl.DateTimeFormat('id-ID', {
		dateStyle: 'medium',
		timeStyle: 'medium',
		timeZone: 'Asia/Makassar'
	});
	const diff = $derived(
		data.other
			? compareLines(historyLines(data.selected, lang), historyLines(data.other, lang))
			: null
	);
	const introChanged = $derived(
		data.other &&
			JSON.stringify(data.selected.translations[lang]) !==
				JSON.stringify(data.other.translations[lang])
	);
	const selected = $derived(data.versions.find((v) => v.id === data.selected.id));
</script>

<svelte:head
	><title>Riwayat versi Sejarah | Admin</title><meta
		name="robots"
		content="noindex,nofollow"
	/></svelte:head
>

{#snippet article(version: typeof data.selected, changes: Set<number> | undefined)}
	{@const intro = version.translations[lang]}
	<article class="surface min-w-0 p-5 wrap-anywhere sm:p-6" {lang}>
		<header class:changed={introChanged}>
			<p class="meta text-gold-dark">{date.format(new Date(version.updatedAt))} WITA</p>
			{#if introChanged}<p class="field-help">Pengantar berbeda</p>{/if}
			<p class="mt-4 text-xs text-muted">{intro.eyebrow}</p>
			<h2 class="mt-1 font-display text-2xl text-heading">{intro.title || 'Judul belum diisi'}</h2>
			<p class="body-copy mt-3">{intro.description}</p>
			{#if intro.verificationNote}<p class="field-help">{intro.verificationNote}</p>{/if}
		</header>
		{#each version.blocks as block, i (block.id)}
			{@const text = block.translations[lang]}
			<section class="mt-6 border-t border-charcoal/10 pt-5" class:changed={changes?.has(i)}>
				<div class="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted">
					{types[block.type]}
					{i + 1}
					{#if changes?.has(i)}<span class="badge badge--draft">Berbeda</span>{/if}
				</div>
				{#if block.type === 'photo'}
					<img
						loading="lazy"
						src={resolve('/article-photo/[id]', { id: block.id })}
						alt={text.heading}
						class="mb-2 max-h-72 w-full object-contain"
					/>
				{:else if text.heading}<h3 class="title-sm mb-2 text-heading">{text.heading}</h3>{/if}
				{#if !text.heading && !text.body}<p class="field-help">
						Belum ada teks dalam bahasa ini.
					</p>{/if}
				<div class="text-sm leading-7 text-body"><ArticleText value={text.body} /></div>
			</section>
		{:else}<p class="field-help">Belum ada bagian artikel.</p>{/each}
	</article>
{/snippet}

<div class="grid min-w-0 gap-5">
	<header>
		<a
			href={resolve('admin/pages/sejarah')}
			class="inline-flex items-center gap-2 text-sm text-heading underline"
			><Icon name="arrow-left" class="size-4" />Kembali ke editor Sejarah</a
		>
		<h1 class="display-md mt-4 text-heading">Riwayat versi</h1>
		<p class="body-copy mt-2">
			Pilih versi untuk membaca naskah tersimpan. Bandingkan dua versi untuk melihat bagian yang
			berbeda.
		</p>
	</header>
	{#if form?.message}<p role="alert" class="alert alert--error">{form.message}</p>{/if}
	<section
		aria-label="Daftar versi"
		class="surface max-h-72 divide-y divide-charcoal/10 overflow-y-auto"
	>
		{#each data.versions as v (v.id)}
			{@const active = v.id === data.selected.id}
			<div class="flex flex-wrap items-center gap-3 px-5 py-4" class:active>
				<div class="min-w-0 flex-1 basis-56">
					<div class="flex flex-wrap items-center gap-2">
						<span class="badge {v.kind === 'live' ? 'badge--published' : 'badge--draft'}"
							>{labels[v.kind]}</span
						>
						<strong class="text-sm wrap-anywhere text-heading">{v.title}</strong>
					</div>
					<p class="mt-1 text-xs text-muted">{date.format(new Date(v.date))} WITA</p>
				</div>
				<a
					class="btn btn--outline btn--sm"
					href={resolve(`admin/pages/sejarah/versions?version=${v.id}#naskah`)}
					aria-current={active ? 'true' : undefined}>{active ? 'Dipilih' : 'Pratinjau'}</a
				>
				{#if !active}<a
						class="btn btn--sm btn--outline"
						href={resolve(
							`admin/pages/sejarah/versions?version=${data.selected.id}&compare=${v.id}#naskah`
						)}>Bandingkan</a
					>{/if}
			</div>
		{/each}
	</section>
	<div id="naskah" class="flex scroll-mt-24 flex-wrap items-center gap-3">
		<select class="field-input max-w-48" aria-label="Bahasa naskah" bind:value={lang}
			><option value="id">Bahasa Indonesia</option><option value="en">Bahasa Inggris</option
			></select
		>
		{#if data.other}<a
				class="text-sm text-heading underline"
				href={resolve(`admin/pages/sejarah/versions?version=${data.selected.id}#naskah`)}
				>Tutup perbandingan</a
			>{/if}
		{#if data.user?.role !== 'reviewer' && data.current.id !== data.selected.id}
			<button class="btn btn--primary btn--sm sm:ml-auto" onclick={() => confirm?.showModal()}
				>Pulihkan versi</button
			>
			<dialog
				bind:this={confirm}
				aria-label="Pulihkan versi"
				class="m-auto w-[min(92vw,28rem)] rounded-lg bg-paper p-6 text-heading backdrop:bg-black/60"
			>
				<h2 class="title-sm">Pulihkan sebagai draf?</h2>
				<p class="my-4 text-sm leading-relaxed">
					Naskah {selected?.title} dari {date.format(new Date(data.selected.updatedAt))} WITA akan disalin
					bersama kedua bahasa dan seluruh foto. {data.current.kind === 'draft'
						? 'Draf saat ini akan diarsipkan.'
						: ''} Halaman publik tetap sama.
				</p>
				<form method="POST" action="?/restore" class="flex flex-wrap justify-end gap-2">
					<input type="hidden" name="source" value={data.selected.id} />
					<input type="hidden" name="current" value={data.current.id} />
					<input type="hidden" name="version" value={data.current.date} />
					<button type="button" class="btn btn--outline btn--sm" onclick={() => confirm?.close()}
						>Batal</button
					>
					<button type="submit" class="btn btn--primary btn--sm">Pulihkan draf</button>
				</form>
			</dialog>
		{/if}
	</div>
	{#if diff}<p role="status" class="text-sm text-muted">
			{introChanged || diff.left.size || diff.right.size
				? 'Bagian yang ditambah, dihapus, dipindah, atau diubah ditandai dengan garis emas.'
				: 'Isi kedua versi sama dalam bahasa ini.'}
		</p>{/if}
	<div class="grid min-w-0 gap-4 {data.other ? 'lg:grid-cols-2' : ''}">
		<div class="min-w-0">
			<p class="mb-2 text-sm font-semibold text-heading">
				Versi terpilih · {selected ? labels[selected.kind] : ''}
			</p>
			{@render article(data.selected, diff?.left)}
		</div>
		{#if data.other}<div class="min-w-0">
				<p class="mb-2 text-sm font-semibold text-heading">
					Pembanding · {labels[
						data.versions.find((v) => v.id === data.other?.id)?.kind ?? 'archive'
					]}
				</p>
				{@render article(data.other, diff?.right)}
			</div>{/if}
	</div>
</div>

<style>
	.active,
	.changed {
		border-inline-start: 3px solid var(--color-gold);
		background: color-mix(in srgb, var(--color-gold) 7%, transparent);
	}
	.changed {
		padding: 1rem;
	}
</style>
