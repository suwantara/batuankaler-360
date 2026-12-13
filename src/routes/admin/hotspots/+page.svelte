<script lang="ts">
	import { resolve } from '$app/paths';
	import { SvelteMap } from 'svelte/reactivity';
	import Icon from '#lib/components/ui/Icon.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type HotspotRow = (typeof data.hotspots)[number];
	type SceneRow = HotspotRow['scene'];
	type SceneGroup = { scene: SceneRow; hotspots: HotspotRow[] };

	function sceneTitle(scene: SceneRow): string {
		return scene.translations.find((item) => item.locale === 'id')?.title ?? scene.slug;
	}

	function hotspotLabel(hotspot: HotspotRow): string {
		return hotspot.translations.find((item) => item.locale === 'id')?.label ?? hotspot.id;
	}

	function targetTitle(hotspot: HotspotRow): string | null {
		const target = hotspot.targetScene;
		if (!target) return null;

		return target.translations.find((item) => item.locale === 'id')?.title ?? target.slug;
	}

	function typeLabel(type: HotspotRow['type']): string {
		if (type === 'navigation') return 'Navigasi';
		if (type === 'external') return 'Eksternal';
		return 'Informasi';
	}

	function typeBadge(type: HotspotRow['type']): string {
		return type === 'navigation' ? 'badge--gold' : 'badge--quiet';
	}

	function targetLabel(hotspot: HotspotRow): string {
		if (hotspot.type === 'navigation') {
			const target = targetTitle(hotspot);
			return target ? `Menuju ${target}` : 'Scene tujuan belum dipilih';
		}

		return hotspot.type === 'external' ? 'Tautan eksternal' : 'Konten informasi';
	}

	function radiansToDegrees(value: number): string {
		return ((value * 180) / Math.PI).toFixed(1);
	}

	let search = $state('');
	const searchTerm = $derived(search.trim().toLowerCase());

	function matchesScene(scene: SceneRow): boolean {
		return (
			scene.slug.toLowerCase().includes(searchTerm) ||
			scene.translations.some(({ title }) => title.toLowerCase().includes(searchTerm))
		);
	}

	const matchingHotspots = $derived(
		searchTerm === ''
			? data.hotspots
			: data.hotspots.filter(
					(hotspot) =>
						matchesScene(hotspot.scene) ||
						(hotspot.targetScene && matchesScene(hotspot.targetScene)) ||
						hotspot.translations.some(
							({ label, title }) =>
								label.toLowerCase().includes(searchTerm) || title.toLowerCase().includes(searchTerm)
						)
				)
	);

	type Category = 'all' | HotspotRow['type'];
	const categories: Category[] = ['all', 'navigation', 'information', 'external'];
	let category = $state<Category>('all');
	const counts = $derived.by(() => {
		const totals: Record<Category, number> = {
			all: matchingHotspots.length,
			navigation: 0,
			information: 0,
			external: 0
		};
		for (const hotspot of matchingHotspots) totals[hotspot.type]++;
		return totals;
	});
	const visibleHotspots = $derived(
		category === 'all'
			? matchingHotspots
			: matchingHotspots.filter((hotspot) => hotspot.type === category)
	);

	const groups = $derived.by(() => {
		const map = new SvelteMap<string, SceneGroup>();

		for (const hotspot of visibleHotspots) {
			const group = map.get(hotspot.scene.id);

			if (group) {
				group.hotspots.push(hotspot);
			} else {
				map.set(hotspot.scene.id, { scene: hotspot.scene, hotspots: [hotspot] });
			}
		}

		return [...map.values()].sort(
			(a, b) =>
				a.scene.sortOrder - b.scene.sortOrder ||
				sceneTitle(a.scene).localeCompare(sceneTitle(b.scene), 'id')
		);
	});
</script>

<svelte:head>
	<title>Hotspot | Admin Pura Batuan Kaler 360</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
		<div>
			<p class="eyebrow">Interaksi panorama</p>
			<div class="mt-4 flex flex-wrap items-center gap-3">
				<h1 class="display-lg text-heading">Hotspot</h1>
				<span class="badge badge--quiet">{visibleHotspots.length} hotspot</span>
				<span class="badge badge--quiet">{groups.length} scene</span>
			</div>
			<p class="body-copy mt-3 max-w-2xl">
				Daftar seluruh hotspot dari semua scene. Buka salah satu hotspot untuk mengubah posisi,
				tipe, tujuan, atau kontennya.
			</p>
		</div>

		<a href={resolve('admin/scenes')} class="btn btn--outline btn--sm w-fit">
			<Icon name="layers" class="h-3.5 w-3.5" />
			Kelola scene
		</a>
	</header>

	{#if data.hotspots.length === 0}
		<div class="surface flex flex-col items-center px-5 py-16 text-center">
			<span
				class="flex h-12 w-12 items-center justify-center rounded-full border border-charcoal/10 bg-sand/60"
			>
				<Icon name="map-pin" class="h-5 w-5 text-heading/30" />
			</span>
			<p class="mt-5 text-sm text-muted">Belum ada hotspot.</p>
			<p class="mt-1 max-w-md text-xs leading-relaxed text-muted">
				Hotspot dibuat dari halaman scene, setelah scene memiliki aset panorama.
			</p>
			<a href={resolve('admin/scenes')} class="btn btn--outline btn--sm mt-5">Buka daftar scene</a>
		</div>
	{:else}
		<div class="surface flex flex-col gap-3 px-4 py-4 sm:px-5">
			<div class="flex flex-col gap-3 sm:flex-row sm:items-center">
				<label class="relative flex items-center gap-2 sm:w-80">
					<Icon name="search" class="pointer-events-none absolute left-3 h-4 w-4 text-muted" />
					<input
						type="search"
						bind:value={search}
						placeholder="Cari hotspot atau scene…"
						aria-label="Cari hotspot"
						class="field-input mt-0! min-h-11 w-full pl-9!"
					/>
				</label>
				<p class="text-xs text-muted" role="status">
					{#if searchTerm || category !== 'all'}
						{visibleHotspots.length} dari {data.hotspots.length} hotspot ditemukan di {groups.length}
						scene.
					{:else}
						Cari berdasarkan label, judul, atau scene asal dan tujuan.
					{/if}
				</p>
			</div>
			<div
				role="group"
				aria-label="Kategori hotspot"
				class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"
			>
				{#each categories as item (item)}
					<button
						type="button"
						aria-pressed={category === item}
						onclick={() => (category = item)}
						class="inline-flex min-h-10 items-center justify-between gap-2 rounded-full border px-3 text-sm font-medium transition-colors {category ===
						item
							? 'border-heading bg-heading text-paper'
							: 'border-heading/20 text-heading hover:bg-heading/5'}"
					>
						{item === 'all' ? 'Semua' : typeLabel(item)}
						<span
							class="rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums {category === item
								? 'bg-paper/15'
								: 'bg-heading/10'}">{counts[item]}</span
						>
					</button>
				{/each}
			</div>
		</div>
		<div class="flex flex-col gap-5">
			{#each groups as group (group.scene.id)}
				<section class="surface overflow-hidden">
					<div
						class="flex flex-wrap items-center justify-between gap-3 border-b border-charcoal/10 px-5 py-4"
					>
						<div class="flex flex-wrap items-center gap-3">
							<h2 class="title-sm text-heading">{sceneTitle(group.scene)}</h2>
							<span
								class="badge {group.scene.status === 'published'
									? 'badge--published'
									: 'badge--draft'}"
							>
								{group.scene.status === 'published' ? 'Tayang' : 'Draf'}
							</span>
							<span class="text-xs text-muted">{group.hotspots.length} hotspot</span>
						</div>

						<a
							href={resolve(`admin/scenes/${group.scene.id}/hotspots`)}
							class="inline-flex items-center gap-1.5 text-xs font-semibold text-heading transition-colors hover:text-gold-dark"
						>
							Kelola hotspot
							<Icon name="arrow-right" class="h-3.5 w-3.5" />
						</a>
					</div>

					<div class="divide-y divide-charcoal/10">
						{#each group.hotspots as hotspot (hotspot.id)}
							<div
								class="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
							>
								<div class="flex min-w-0 items-start gap-3">
									<span class="badge {typeBadge(hotspot.type)}">{typeLabel(hotspot.type)}</span>
									<div class="min-w-0">
										<p class="truncate text-sm font-semibold text-heading">
											{hotspotLabel(hotspot)}
										</p>
										<p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
											<span>{targetLabel(hotspot)}</span>
											<span class="h-1 w-1 rounded-full bg-charcoal/20" aria-hidden="true"></span>
											<span>
												yaw {radiansToDegrees(hotspot.yaw)}° · pitch {radiansToDegrees(
													hotspot.pitch
												)}°
											</span>
											{#if !hotspot.isActive}
												<span class="badge badge--draft">Nonaktif</span>
											{/if}
										</p>
									</div>
								</div>

								<form
									method="GET"
									action={resolve(`admin/scenes/${group.scene.id}/hotspots`)}
									class="shrink-0"
								>
									<input type="hidden" name="hotspot" value={hotspot.id} />
									<button
										type="submit"
										class="inline-flex items-center gap-1.5 text-xs font-semibold text-heading transition-colors hover:text-gold-dark"
									>
										Edit
										<Icon name="arrow-up-right" class="h-3.5 w-3.5" />
									</button>
								</form>
							</div>
						{/each}
					</div>
				</section>
			{:else}
				<div class="surface px-5 py-12 text-center">
					<p class="text-sm wrap-anywhere text-muted">
						{#if category !== 'all' && matchingHotspots.length > 0}
							Tidak ada hotspot dalam kategori {typeLabel(category)}{searchTerm
								? ` untuk pencarian “${search.trim()}”`
								: ''}.
						{:else}
							Tidak ada hotspot yang cocok dengan pencarian “{search}”.
						{/if}
					</p>
					{#if category !== 'all' && matchingHotspots.length > 0}
						<button
							type="button"
							class="btn btn--outline btn--sm mt-4"
							onclick={() => (category = 'all')}>Tampilkan semua kategori</button
						>
					{:else}
						<button
							type="button"
							class="btn btn--outline btn--sm mt-4"
							onclick={() => (search = '')}>Hapus pencarian</button
						>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</div>
