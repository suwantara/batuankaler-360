<script lang="ts">
	import { untrack } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ConfirmDeleteForm from '#lib/components/admin/ConfirmDeleteForm.svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Point = (typeof data.points)[number];
	type UsageFilter = 'all' | 'used' | 'unused';
	type LinkedScene = { id: string; slug: string; title: string; count: number };

	const filters: UsageFilter[] = ['all', 'used', 'unused'];
	const filterLabels: Record<UsageFilter, string> = {
		all: 'Semua',
		used: 'Terpasang',
		unused: 'Belum dipakai'
	};

	let search = $state('');
	let usage = $state<UsageFilter>('all');
	let creating = $state(untrack(() => form?.id === null && Boolean(form?.errors)));
	let titleInput = $state<HTMLInputElement>();

	const term = $derived(search.trim().toLowerCase());

	function translationFor(point: Point | null, locale: 'id' | 'en') {
		return point?.translations.find((item) => item.locale === locale);
	}

	function linkedScenes(point: Point): LinkedScene[] {
		const map = new SvelteMap<string, LinkedScene>();
		for (const placement of point.placements) {
			const scene = placement.scene;
			const existing = map.get(scene.id);
			if (existing) {
				existing.count += 1;
				continue;
			}
			const title =
				scene.translations?.find((item) => item.locale === 'id')?.title.trim() || scene.slug;
			map.set(scene.id, { id: scene.id, slug: scene.slug, title, count: 1 });
		}
		return [...map.values()];
	}

	const searched = $derived(
		term === ''
			? data.points
			: data.points.filter(
					(point) =>
						point.translations.some(
							(item) =>
								item.title.toLowerCase().includes(term) ||
								item.description.toLowerCase().includes(term)
						) ||
						point.placements.some(
							(placement) =>
								placement.scene.slug.toLowerCase().includes(term) ||
								placement.scene.translations?.some((item) =>
									item.title.toLowerCase().includes(term)
								)
						)
				)
	);

	const counts = $derived.by(() => {
		let used = 0;
		for (const point of searched) {
			if (point.placements.length > 0) used += 1;
		}
		return {
			all: searched.length,
			used,
			unused: searched.length - used
		};
	});

	const visible = $derived(
		usage === 'all'
			? searched
			: usage === 'used'
				? searched.filter((point) => point.placements.length > 0)
				: searched.filter((point) => point.placements.length === 0)
	);

	function formValue(
		point: Point | null,
		field: 'titleId' | 'bodyId' | 'titleEn' | 'bodyEn',
		fallback: string
	): string {
		if (form?.id === (point?.id ?? null) && form?.values) {
			const candidate = form.values[field];
			if (typeof candidate === 'string') return candidate;
		}
		return fallback;
	}

	function formError(point: Point | null, field: string): string {
		if (form?.id === (point?.id ?? null) && form?.errors) {
			return Object.entries(form.errors).find(([key]) => key === field)?.[1] ?? '';
		}
		return '';
	}

	function openCreate(): void {
		creating = !creating;
		if (creating) {
			queueMicrotask(() => titleInput?.focus());
		}
	}
</script>

<svelte:head>
	<title>Bank Informasi | Admin Pura Batuan Kaler 360</title>
</svelte:head>

<div class="info-page flex flex-col gap-6">
	<header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
		<div>
			<p class="eyebrow">Konten bersama</p>
			<h1 class="display-lg mt-4 text-heading">Bank Informasi</h1>
			<p class="body-copy mt-3 max-w-2xl">
				Kelola judul dan penjelasan untuk titik informasi virtual tour. Perubahan di sini otomatis
				memperbarui semua hotspot yang terhubung.
			</p>
		</div>
		<button
			type="button"
			class="btn btn--primary btn--sm w-fit shrink-0"
			aria-expanded={creating}
			onclick={openCreate}
		>
			<Icon name={creating ? 'close' : 'plus'} class="size-4" />
			{creating ? 'Tutup formulir' : 'Tambah informasi'}
		</button>
	</header>

	{#if form?.errors}
		<div role="alert" class="alert alert--error">{Object.values(form.errors).join(' ')}</div>
	{:else if page.url.searchParams.get('saved') === '1'}
		<p role="status" class="alert alert--success">Informasi berhasil disimpan.</p>
	{:else if page.url.searchParams.get('deleted') === '1'}
		<p role="status" class="alert alert--success">Informasi berhasil dihapus.</p>
	{/if}

	{#snippet translationFields(point: Point | null, focusFirst: boolean)}
		{@const idText = translationFor(point, 'id')}
		{@const enText = translationFor(point, 'en')}
		{@const titleIdErr = formError(point, 'titleId')}
		{@const bodyIdErr = formError(point, 'bodyId')}
		{@const titleEnErr = formError(point, 'titleEn')}
		{@const bodyEnErr = formError(point, 'bodyEn')}
		<div class="grid gap-4 lg:grid-cols-2">
			<section class="rounded-md border border-line/15 bg-sand/45 p-4">
				<h3 class="text-sm font-semibold text-heading">Bahasa Indonesia</h3>
				<div class="mt-3 grid gap-3">
					<label class="block">
						<span class="field-label">Judul</span>
						{#if focusFirst}
							<input
								bind:this={titleInput}
								class="field-input"
								required
								maxlength="200"
								name="titleId"
								placeholder="Contoh: Gapura masuk"
								aria-invalid={titleIdErr ? 'true' : undefined}
								value={formValue(point, 'titleId', idText?.title ?? '')}
							/>
						{:else}
							<input
								class="field-input"
								required
								maxlength="200"
								name="titleId"
								placeholder="Contoh: Gapura masuk"
								aria-invalid={titleIdErr ? 'true' : undefined}
								value={formValue(point, 'titleId', idText?.title ?? '')}
							/>
						{/if}
						{#if titleIdErr}<p class="field-error">{titleIdErr}</p>{/if}
					</label>
					<label class="block">
						<span class="field-label">Deskripsi</span>
						<textarea
							class="field-input"
							required
							rows="4"
							maxlength="5000"
							name="bodyId"
							placeholder="Tuliskan penjelasan singkat untuk pengunjung…"
							aria-invalid={bodyIdErr ? 'true' : undefined}
							value={formValue(point, 'bodyId', idText?.description ?? '')}></textarea>
						{#if bodyIdErr}<p class="field-error">{bodyIdErr}</p>{/if}
					</label>
				</div>
			</section>

			<section class="rounded-md border border-line/15 bg-sand/45 p-4">
				<h3 class="text-sm font-semibold text-heading">English</h3>
				<div class="mt-3 grid gap-3">
					<label class="block">
						<span class="field-label">Title</span>
						<input
							class="field-input"
							required
							maxlength="200"
							name="titleEn"
							placeholder="Example: Entrance gate"
							aria-invalid={titleEnErr ? 'true' : undefined}
							value={formValue(point, 'titleEn', enText?.title ?? '')}
						/>
						{#if titleEnErr}<p class="field-error">{titleEnErr}</p>{/if}
					</label>
					<label class="block">
						<span class="field-label">Description</span>
						<textarea
							class="field-input"
							required
							rows="4"
							maxlength="5000"
							name="bodyEn"
							placeholder="Write a brief explanation for visitors…"
							aria-invalid={bodyEnErr ? 'true' : undefined}
							value={formValue(point, 'bodyEn', enText?.description ?? '')}></textarea>
						{#if bodyEnErr}<p class="field-error">{bodyEnErr}</p>{/if}
					</label>
				</div>
			</section>
		</div>
	{/snippet}

	{#if creating}
		<section class="surface info-panel p-4 sm:p-6" aria-label="Tambah informasi baru">
			<div class="flex items-start justify-between gap-3">
				<div>
					<h2 class="title-sm text-heading">Tambah informasi baru</h2>
					<p class="mt-1 text-sm text-body">
						Setelah disimpan, informasi ini dapat dipilih dari editor hotspot di scene mana saja.
					</p>
				</div>
				<button
					type="button"
					class="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-heading"
					onclick={() => (creating = false)}
				>
					Tutup
					<Icon name="close" class="size-4" />
				</button>
			</div>

			<form method="POST" action="?/save" class="mt-5 flex flex-col gap-4">
				{@render translationFields(null, true)}
				<div class="flex flex-wrap items-center gap-3 border-t border-line/15 pt-4">
					<button type="submit" class="btn btn--primary btn--sm">
						<Icon name="check" class="size-4" />
						Simpan informasi
					</button>
					<button type="button" class="btn btn--outline btn--sm" onclick={() => (creating = false)}>
						Batal
					</button>
				</div>
			</form>
		</section>
	{/if}

	{#if data.points.length === 0}
		<div class="surface flex flex-col items-center px-5 py-16 text-center">
			<span
				class="flex size-12 items-center justify-center rounded-full border border-line/15 bg-sand/60"
			>
				<Icon name="info" class="size-5 text-heading/45" />
			</span>
			<p class="mt-5 text-sm font-medium text-heading">Belum ada informasi tersimpan.</p>
			<p class="mt-1 max-w-md text-xs leading-relaxed text-muted">
				Tambahkan judul dan deskripsi agar dapat digunakan ulang di beberapa hotspot sekaligus.
			</p>
			{#if !creating}
				<button type="button" class="btn btn--primary btn--sm mt-5" onclick={openCreate}>
					<Icon name="plus" class="size-4" />
					Tambah informasi pertama
				</button>
			{/if}
		</div>
	{:else}
		<div
			class="surface flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
		>
			<div class="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
				<label class="relative flex items-center sm:w-80">
					<span class="sr-only">Cari informasi</span>
					<Icon name="search" class="pointer-events-none absolute left-3.5 size-4 text-muted" />
					<input
						class="field-input mt-0! min-h-11 w-full pl-10!"
						type="search"
						aria-label="Cari informasi"
						placeholder="Cari judul, isi, atau scene…"
						bind:value={search}
					/>
				</label>
				{#if term || usage !== 'all'}
					<p class="text-xs text-muted" role="status">
						{visible.length} dari {data.points.length} informasi
					</p>
				{/if}
			</div>

			<div role="group" aria-label="Filter penggunaan" class="flex flex-wrap gap-2">
				{#each filters as item (item)}
					<button
						type="button"
						aria-pressed={usage === item}
						onclick={() => (usage = item)}
						class="inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors {usage ===
						item
							? 'border-heading bg-heading text-paper'
							: 'border-heading/20 text-heading hover:bg-heading/5'}"
					>
						{filterLabels[item]}
						<span
							class="rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums {usage === item
								? 'bg-paper/15'
								: 'bg-heading/10'}">{counts[item]}</span
						>
					</button>
				{/each}
			</div>
		</div>

		<div class="surface divide-y divide-line/15 overflow-hidden">
			{#each visible as point (point.id)}
				{@const idText = translationFor(point, 'id')}
				{@const scenes = linkedScenes(point)}
				<details class="info-item" open={form?.id === point.id}>
					<summary
						class="flex cursor-pointer list-none items-center gap-3 p-4 transition-colors hover:bg-gold/10 sm:gap-4 sm:px-6 sm:py-5 [&::-webkit-details-marker]:hidden"
					>
						<span
							class="hidden size-11 shrink-0 items-center justify-center rounded-md bg-sand text-heading sm:flex"
						>
							<Icon name="info" class="size-5" />
						</span>
						<span class="min-w-0 flex-1">
							<span class="flex flex-wrap items-center gap-2">
								<strong class="font-semibold wrap-anywhere text-heading"
									>{idText?.title ?? point.id}</strong
								>
								<span class="badge {point.placements.length ? 'badge--published' : 'badge--draft'}">
									{point.placements.length ? `${point.placements.length} titik` : 'Belum dipakai'}
								</span>
							</span>
							{#if idText?.description}
								<span class="mt-1 line-clamp-2 text-sm leading-relaxed wrap-anywhere text-body">
									{idText.description}
								</span>
							{/if}
							{#if scenes.length}
								<span class="mt-1.5 block truncate text-xs text-muted">
									Dipakai di {scenes.map((scene) => scene.title).join(', ')}
								</span>
							{/if}
						</span>
						<span
							class="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-heading"
						>
							<span class="label-closed">Ubah</span>
							<span class="label-open hidden">Tutup</span>
							<Icon name="chevron-down" class="chevron size-4 transition-transform duration-200" />
						</span>
					</summary>

					<div class="info-panel border-t border-line/15 p-4 sm:p-6">
						<div class="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted">
							{#if scenes.length}
								<span>Dipakai di scene:</span>
								{#each scenes as scene (scene.id)}
									<a
										href={resolve(`admin/scenes/${scene.id}/hotspots`)}
										class="inline-flex items-center gap-1 rounded-full border border-line/20 bg-sand/50 px-2.5 py-1 font-medium text-heading transition-colors hover:border-gold-dark"
									>
										{scene.title}{scene.count > 1 ? ` (${scene.count})` : ''}
										<Icon name="arrow-up-right" class="size-3" />
									</a>
								{/each}
							{:else}
								<span
									>Belum terhubung ke hotspot mana pun. Dapat dihapus jika tidak lagi dibutuhkan.</span
								>
							{/if}
						</div>

						<form method="POST" action="?/save" class="flex flex-col gap-4">
							<input type="hidden" name="id" value={point.id} />
							{@render translationFields(point, false)}
							<div class="flex flex-wrap items-center gap-3 border-t border-line/15 pt-4">
								<button type="submit" class="btn btn--primary btn--sm">
									<Icon name="check" class="size-4" />
									Simpan informasi
								</button>
							</div>
						</form>

						{#if !point.placements.length}
							<div
								class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line/15 pt-4"
							>
								<p class="text-xs text-muted">
									Informasi ini belum terpasang pada hotspot apa pun.
								</p>
								<ConfirmDeleteForm
									action="?/delete"
									fields={{ id: point.id }}
									buttonLabel="Hapus informasi"
									confirmTitle="Hapus informasi yang tidak digunakan?"
								/>
							</div>
						{/if}
					</div>
				</details>
			{:else}
				<div class="p-8 text-center text-sm text-body">
					<p>Tidak ada informasi yang cocok dengan pencarian atau filter saat ini.</p>
					<button
						type="button"
						class="btn btn--outline btn--sm mt-4"
						onclick={() => {
							search = '';
							usage = 'all';
						}}
					>
						Tampilkan semua
					</button>
				</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.info-page :global(.btn) {
		font-size: 0.875rem;
		text-transform: none;
		letter-spacing: normal;
	}
	.info-panel {
		box-shadow: inset 3px 0 var(--color-gold-dark);
	}
	.info-item[open] > summary :global(.chevron) {
		transform: rotate(180deg);
	}
	.info-item[open] > summary .label-closed {
		display: none;
	}
	.info-item[open] > summary .label-open {
		display: inline;
	}
</style>
