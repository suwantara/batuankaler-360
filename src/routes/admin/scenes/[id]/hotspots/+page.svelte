<script lang="ts">
	import { resolve } from '$app/paths';
	import ConfirmDeleteForm from '#lib/components/admin/ConfirmDeleteForm.svelte';
	import HotspotForm from '#lib/components/admin/HotspotForm.svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import { emptyHotspotFormValues, type HotspotFormValues } from '#lib/schemas/scene.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const radiansToDegrees = (value: number) => ((value * 180) / Math.PI).toFixed(2);

	function sceneTitle(scene: typeof data.scene): string {
		return scene.translations.find((item) => item.locale === 'id')?.title ?? scene.slug;
	}

	function hotspotValues(hotspot: (typeof data.scene.hotspots)[number]): HotspotFormValues {
		const id = hotspot.translations.find((item) => item.locale === 'id');
		const en = hotspot.translations.find((item) => item.locale === 'en');

		return {
			type: hotspot.type,
			informationPointId: hotspot.informationPointId ?? '',
			customArrival: hotspot.arrivalYaw !== null,
			createReturn: false,
			arrivalYaw: hotspot.arrivalYaw === null ? '' : radiansToDegrees(hotspot.arrivalYaw),
			arrivalPitch: hotspot.arrivalPitch === null ? '' : radiansToDegrees(hotspot.arrivalPitch),
			returnYaw: '',
			returnPitch: '',
			targetSceneId: hotspot.targetSceneId ?? '',
			yaw: radiansToDegrees(hotspot.yaw),
			pitch: radiansToDegrees(hotspot.pitch),
			sortOrder: String(hotspot.sortOrder),
			isActive: hotspot.isActive,
			labelId: id?.label ?? '',
			titleId: id?.title ?? '',
			bodyId: id?.description ?? '',
			labelEn: en?.label ?? '',
			titleEn: en?.title ?? '',
			bodyEn: en?.description ?? '',
			externalUrl: id?.externalUrl ?? ''
		};
	}

	const createValues = $derived(
		form?.hotspotId === null && form.values ? form.values : emptyHotspotFormValues
	);
	const createErrors = $derived(form?.hotspotId === null ? (form?.errors ?? {}) : {});
	const openHotspotId = $derived(form ? form.hotspotId : data.selectedHotspotId);
	$effect(() => {
		if (openHotspotId) {
			const selected = document.getElementById('titik-' + openHotspotId);
			selected?.scrollIntoView({ block: 'start' });
		}
	});
	const panorama = $derived(
		data.scene.panoramaAsset
			? { src: data.scene.panoramaAsset.originalPath, width: data.scene.panoramaAsset.width }
			: null
	);

	function valuesFor(hotspot: (typeof data.scene.hotspots)[number]): HotspotFormValues {
		return form?.hotspotId === hotspot.id && form.values ? form.values : hotspotValues(hotspot);
	}

	function errorsFor(hotspot: (typeof data.scene.hotspots)[number]): Record<string, string> {
		return form?.hotspotId === hotspot.id ? (form?.errors ?? {}) : {};
	}
</script>

<svelte:head>
	<title>Hotspot {sceneTitle(data.scene)} | Admin Pura Batuan Kaler 360</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<header class="flex flex-col gap-4">
		<nav class="flex flex-wrap items-center gap-2 text-xs text-muted" aria-label="Breadcrumb">
			<a href={resolve('admin/scenes')} class="transition-colors hover:text-heading">Lokasi</a>
			<Icon name="chevron-right" class="h-3 w-3" />
			<a
				href={resolve(`admin/scenes/${data.scene.id}`)}
				class="transition-colors hover:text-heading">{sceneTitle(data.scene)}</a
			>
			<Icon name="chevron-right" class="h-3 w-3" />
			<span class="text-heading/75">Titik interaktif</span>
		</nav>

		<div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
			<div>
				<p class="eyebrow">Interaksi panorama</p>
				<h1 class="display-lg mt-4 text-heading">Titik interaktif</h1>
				<p class="mt-2 text-sm text-muted">
					{sceneTitle(data.scene)} · {data.scene.hotspots.length} titik
				</p>
			</div>
			<div class="flex flex-wrap gap-2">
				<a href={resolve('admin/hotspots')} class="btn btn--outline btn--sm">Semua titik</a>
				<a href={resolve(`admin/scenes/${data.scene.id}`)} class="btn btn--outline btn--sm">
					<Icon name="arrow-left" class="h-3.5 w-3.5" />
					Kembali ke lokasi
				</a>
			</div>
		</div>
	</header>

	<nav class="surface flex flex-wrap items-center gap-1 p-2" aria-label="Bagian hotspot">
		<a
			href="#hotspot-baru"
			class="inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-semibold text-muted transition-colors hover:text-heading"
		>
			<Icon name="plus" class="h-3.5 w-3.5" />
			Tambah titik
		</a>
		<a
			href="#hotspot-daftar"
			class="inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-semibold text-muted transition-colors hover:text-heading"
		>
			<Icon name="map-pin" class="h-3.5 w-3.5" />
			Daftar titik ({data.scene.hotspots.length})
		</a>
	</nav>

	<section id="hotspot-baru" class="surface scroll-mt-40 p-5 sm:p-6">
		<div class="flex items-center gap-3 border-b border-charcoal/10 pb-4">
			<span class="badge badge--gold">Baru</span>
			<h2 class="title-sm text-heading">Tambah titik</h2>
		</div>
		<div class="mt-5">
			<HotspotForm
				values={createValues}
				locationName={sceneTitle(data.scene)}
				scenes={data.scenes}
				points={data.points}
				references={data.references}
				sourcePublished={data.scene.status === 'published'}
				errors={createErrors}
				sceneId={data.scene.id}
				{panorama}
				action="?/create"
				submitLabel="Simpan titik"
			/>
		</div>
	</section>

	<section id="hotspot-daftar" class="flex scroll-mt-40 flex-col gap-3">
		<div class="flex items-center justify-between gap-4">
			<h2 class="title-sm text-heading">Daftar titik</h2>
			<span class="badge badge--quiet">{data.scene.hotspots.length} item</span>
		</div>

		{#if data.scene.hotspots.length === 0}
			<div class="surface flex flex-col items-center px-5 py-12 text-center">
				<Icon name="map-pin" class="h-7 w-7 text-heading/20" />
				<p class="mt-4 text-sm text-muted">Belum ada titik di lokasi ini.</p>
			</div>
		{:else}
			{#each data.scene.hotspots as hotspot (hotspot.id)}
				<details
					id="titik-{hotspot.id}"
					class="surface scroll-mt-32"
					open={openHotspotId === hotspot.id}
				>
					<summary
						class="flex cursor-pointer list-none flex-col gap-2 px-5 py-4 transition-colors hover:bg-line/[0.03] sm:flex-row sm:items-center sm:justify-between [&::-webkit-details-marker]:hidden"
					>
						<div class="flex flex-wrap items-center gap-2.5">
							<span class="badge {hotspot.type === 'navigation' ? 'badge--gold' : 'badge--quiet'}">
								{hotspot.type === 'navigation'
									? 'Perpindahan'
									: hotspot.type === 'external'
										? 'Tautan'
										: 'Informasi'}
							</span>
							<span class="font-medium text-heading">
								{hotspot.translations.find((item) => item.locale === 'id')?.label ?? hotspot.id}
							</span>
							{#if !hotspot.isActive}
								<span class="badge badge--draft">Nonaktif</span>
							{/if}
						</div>
						<p class="text-xs text-muted">Ubah titik</p>
					</summary>

					<div class="border-t border-charcoal/10 p-5">
						<HotspotForm
							values={valuesFor(hotspot)}
							locationName={sceneTitle(data.scene)}
							scenes={data.scenes}
							points={data.points}
							references={data.references}
							sourcePublished={data.scene.status === 'published'}
							errors={errorsFor(hotspot)}
							sceneId={data.scene.id}
							hotspotId={hotspot.id}
							{panorama}
							action="?/update"
							submitLabel="Simpan perubahan"
						/>

						<ConfirmDeleteForm
							action="?/delete"
							fields={{ hotspotId: hotspot.id }}
							buttonLabel="Hapus titik"
							formClass="mt-5 border-t border-danger/15 pt-4"
							confirmTitle="Hapus titik?"
							confirmDescription="Titik akan dihapus dari lokasi ini. Tindakan ini tidak dapat dibatalkan."
						/>
					</div>
				</details>
			{/each}
		{/if}
	</section>
</div>
