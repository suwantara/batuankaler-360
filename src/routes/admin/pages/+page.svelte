<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/ui/Icon.svelte';
	import { localeHref } from '#lib/i18n/index.ts';
	import { getSitePageDefinition } from '#lib/site-pages.ts';
	import type { SitePageAdmin } from '#lib/types/site-page.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	function definitionFor(page: SitePageAdmin) {
		return getSitePageDefinition(page.slug);
	}

	const tasks = {
		beranda: { icon: 'grid', hint: 'Foto utama, sambutan, dan pengantar situs.' },
		sejarah: { icon: 'file', hint: 'Cerita tentang pura, foto sejarah, dan sumber tulisan.' },
		panduan: { icon: 'compass', hint: 'Tata tertib, pakaian, dan petunjuk bagi pengunjung.' },
		area: { icon: 'map-pin', hint: 'Judul dan pengantar halaman Area.' },
		galeri: { icon: 'image', hint: 'Judul dan pengantar halaman Galeri.' }
	} as const;

	function updatedLabel(page: SitePageAdmin): string {
		return new Intl.DateTimeFormat('id-ID', {
			dateStyle: 'medium',
			timeZone: 'Asia/Makassar'
		}).format(new Date(page.updatedAt));
	}
</script>

<svelte:head>
	<title>Halaman | Admin Pura Batuan Kaler 360</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<header>
		<p class="eyebrow">Konten</p>
		<h1 class="display-lg mt-4 text-heading">Halaman</h1>
		<p class="body-copy mt-3 max-w-2xl">Pilih halaman yang ingin Anda ubah.</p>
	</header>
	<div class="surface divide-y divide-line/15">
		{#each data.pages as page (page.id)}
			{@const definition = definitionFor(page)}
			{#if definition}
				{@const task = tasks[definition.slug]}
				<section class="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:flex-nowrap sm:p-5">
					<span
						class="hidden size-12 shrink-0 items-center justify-center rounded-full bg-sand text-heading sm:flex"
						><Icon name={task.icon} class="size-5" /></span
					>
					<div class="min-w-0 flex-auto">
						<div class="flex flex-wrap items-center gap-2">
							<h2 class="font-display text-2xl text-heading">{definition.label}</h2>
							<span
								class="badge {page.status === 'published' ? 'badge--published' : 'badge--draft'}"
								>{page.status === 'published'
									? 'Tayang'
									: page.hasPublishedVersion
										? 'Ada draf baru'
										: 'Draf'}</span
							>
						</div>
						<p class="mt-1 text-sm leading-relaxed text-body">{task.hint}</p>
						<div class="mt-1 flex flex-wrap items-center gap-x-4 text-sm text-muted">
							<span class="text-xs">Diubah {updatedLabel(page)}</span>
							{#if page.status === 'published' || page.hasPublishedVersion}
								<a
									href={localeHref('id', definition.path)}
									class="inline-flex min-h-8 items-center gap-1 underline underline-offset-4"
									aria-label={'Lihat ' + definition.label + ' di situs'}
									>Lihat di situs<Icon name="external" class="size-3.5" /></a
								>
							{/if}
							{#if page.slug === 'area' || page.slug === 'galeri'}
								<a
									class="inline-flex min-h-8 items-center gap-1 font-medium text-heading underline underline-offset-4"
									href={page.slug === 'area' ? resolve('admin/areas') : resolve('admin/gallery')}
									>{page.slug === 'area' ? 'Kelola daftar area' : 'Kelola foto galeri'}</a
								>
							{/if}
						</div>
					</div>
					<a
						href={page.slug === 'beranda'
							? resolve('admin/home')
							: resolve(`admin/pages/${page.slug}`)}
						class="btn btn--outline btn--sm w-full shrink-0 justify-between text-sm tracking-normal normal-case sm:w-44"
						>Ubah {definition.label}<Icon name="chevron-right" class="size-4" /></a
					>
				</section>
			{/if}
		{/each}
	</div>
</div>
