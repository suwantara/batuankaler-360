<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/ui/Icon.svelte';
	import { localeHref } from '#lib/i18n/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let ready = $state(false);
	onMount(() => {
		ready = true;
	});

	let query = $state('');
	let status = $state('');
	const reviewer = $derived(data.user?.role === 'reviewer');
	const search = $derived(query.trim().toLowerCase());
	const visible = $derived(
		data.areas.filter(
			(area) =>
				(!status || area.status === status) &&
				[area.slug, area.translations.id.title, area.translations.en.title].some((value) =>
					value.toLowerCase().includes(search)
				)
		)
	);

	function areaTitle(area: (typeof data.areas)[number]): string {
		return area.translations.id.title.trim() || area.slug;
	}

	function updatedLabel(area: (typeof data.areas)[number]): string {
		return new Intl.DateTimeFormat('id-ID', {
			dateStyle: 'medium',
			timeZone: 'Asia/Makassar'
		}).format(new Date(area.updatedAt));
	}
</script>

<svelte:head>
	<title>Area | Admin Pura Batuan Kaler 360</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
		<div>
			<p class="eyebrow">Konten</p>
			<h1 class="display-lg mt-4 text-heading">Area</h1>
			<p class="body-copy mt-2">Area ditampilkan sesuai urutan di situs publik.</p>
		</div>
		{#if !reviewer}<a href={resolve('admin/areas/new')} class="btn btn--primary btn--sm w-fit">
				<Icon name="plus" class="h-4 w-4" />Tambah area</a
			>{/if}
	</header>

	<section class="grid min-w-0 gap-4" aria-label="Daftar area">
		{#if data.areas.length}
			<div class="flex flex-wrap items-end gap-3">
				<label class="min-w-0 flex-1 basis-56">
					<span class="field-label">Cari area</span>
					<input
						type="search"
						disabled={!ready}
						class="field-input"
						bind:value={query}
						placeholder="Nama area atau slug"
					/>
				</label>
				<label class="grow sm:grow-0">
					<span class="field-label">Publikasi</span>
					<select disabled={!ready} class="field-input" bind:value={status}>
						<option value="">Semua status</option>
						<option value="published">Tayang</option>
						<option value="draft">Draf</option>
					</select>
				</label>
			</div>
			<p role="status" class="text-sm text-muted">{visible.length} dari {data.areas.length} area</p>
		{/if}
		{#if visible.length}
			<div class="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
				{#each visible as area (area.id)}
					{@const en = area.translations.en}
					<article class="surface flex min-w-0 flex-col p-5 sm:p-6">
						<header class="flex items-center justify-between gap-2">
							<span class="flex items-center gap-2 text-xs text-muted"
								>Urutan<span class="font-display text-3xl text-gold-dark"
									>{String(area.sortOrder).padStart(2, '0')}</span
								></span
							>
							<span
								class="badge {area.status === 'published' ? 'badge--published' : 'badge--draft'}"
								>{area.status === 'published' ? 'Tayang' : 'Draf'}</span
							>
						</header>
						<h2 class="mt-4 font-display text-3xl wrap-anywhere text-heading">{areaTitle(area)}</h2>
						<p class="mt-1 text-xs wrap-anywhere text-muted">/area/{area.slug}</p>
						<p class="mt-4 mb-5 line-clamp-3 text-sm leading-relaxed wrap-anywhere text-muted">
							{area.translations.id.description.trim() || 'Deskripsi belum diisi.'}
						</p>
						<div class="mt-auto flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-heading">
							<span class="inline-flex items-center gap-1.5"
								><Icon name="layers" class="h-4 w-4" />{area.sceneCount} scene</span
							>
							<span class="inline-flex items-center gap-1.5"
								><Icon name="globe" class="h-4 w-4" />{en.title.trim() && en.description.trim()
									? 'ID · EN'
									: 'EN belum lengkap'}</span
							>
						</div>
						<p class="mt-3 text-xs text-muted">Diperbarui {updatedLabel(area)}</p>
						<footer
							class="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-charcoal/10 pt-4"
						>
							{#if area.status === 'published'}
								<a
									href={localeHref('id', `/area/${area.slug}`)}
									class="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-heading hover:underline"
								>
									<Icon name="eye" class="h-4 w-4" />Lihat<span class="sr-only">
										{areaTitle(area)} di situs</span
									></a
								>
							{/if}
							<a href={resolve(`admin/areas/${area.id}`)} class="btn btn--outline btn--sm ml-auto"
								>{reviewer ? 'Detail' : 'Edit'}<span class="sr-only"> {areaTitle(area)}</span><Icon
									name="arrow-right"
									class="h-4 w-4"
								/></a
							>
						</footer>
					</article>
				{/each}
			</div>
		{:else}
			<div class="surface flex flex-col items-center gap-4 p-10 text-center">
				<Icon name="cube" class="h-7 w-7 text-muted" />
				{#if data.areas.length}
					<p class="text-heading">Tidak ada area yang cocok.</p>
					<button
						type="button"
						class="btn btn--outline btn--sm"
						onclick={() => {
							query = '';
							status = '';
						}}>Atur ulang</button
					>
				{:else}<p class="text-heading">Belum ada area.</p>{/if}
			</div>
		{/if}
	</section>
</div>
