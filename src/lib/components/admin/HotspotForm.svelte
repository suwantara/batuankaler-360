<script lang="ts">
	import SceneTargetPicker from './SceneTargetPicker.svelte';
	import PanoramaViewer from '#lib/components/tour/PanoramaViewer.svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import type { Locale } from '#lib/i18n/locales.ts';
	import type { HotspotFormValues } from '#lib/schemas/scene.ts';
	import {
		degreesToRadians,
		formatDegrees,
		parseCoordinate,
		radiansToDegrees
	} from '#lib/tour/coordinates.ts';
	import type { TourScene } from '#lib/tour/scenes.ts';

	let {
		values,
		scenes,
		errors = {},
		sceneId,
		hotspotId,
		action,
		submitLabel,
		panorama
	}: {
		values: HotspotFormValues;
		scenes: Array<{ id: string; translations: Array<{ locale: Locale; title: string }> }>;
		errors?: Record<string, string>;
		sceneId: string;
		hotspotId?: string;
		action: string;
		submitLabel: string;
		panorama: { src: string; width: number } | null;
	} = $props();

	// Local editable copy of server values; reset when a form action returns new values.
	// svelte-ignore state_referenced_locally
	let form = $state<HotspotFormValues>({ ...values });
	let pickerOpen = $state(false);

	const valuesSignature = $derived(JSON.stringify(values));
	let lastValuesSignature: string | undefined;
	let initialized = false;

	$effect(() => {
		const signature = valuesSignature;

		if (!initialized) {
			initialized = true;
			lastValuesSignature = signature;
			return;
		}

		if (signature === lastValuesSignature) return;

		lastValuesSignature = signature;
		form = { ...values };
	});

	const previewScene = $derived(
		panorama
			? ({
					id: panorama.src,
					slug: 'preview',
					panorama: { src: panorama.src, thumbnail: '', width: panorama.width },
					initialView: {
						yaw: degreesToRadians(parseCoordinate(form.yaw)),
						pitch: degreesToRadians(parseCoordinate(form.pitch)),
						fov: Math.PI / 2
					},
					translations: {
						id: { title: '', description: '' },
						en: { title: '', description: '' }
					},
					hotspots: []
				} satisfies TourScene)
			: null
	);

	function handleCoordinatePick(coords: { yaw: number; pitch: number }): void {
		form.yaw = formatDegrees(radiansToDegrees(coords.yaw));
		form.pitch = formatDegrees(radiansToDegrees(coords.pitch));
	}

	const fieldLabels: Record<string, string> = {
		form: 'Form',
		type: 'Tipe hotspot',
		targetSceneId: 'Scene tujuan',
		yaw: 'Yaw',
		pitch: 'Pitch',
		sortOrder: 'Urutan',
		labelId: 'Label ID',
		titleId: 'Judul ID',
		bodyId: 'Deskripsi ID',
		labelEn: 'Label EN',
		titleEn: 'Judul EN',
		bodyEn: 'Deskripsi EN',
		externalUrl: 'URL eksternal'
	};

	const targets = $derived(
		scenes.map((scene) => ({
			id: scene.id,
			label: scene.translations.find((item) => item.locale === 'id')?.title ?? scene.id
		}))
	);
</script>

<form method="POST" {action} class="flex flex-col gap-5">
	<input type="hidden" name="sceneId" value={sceneId} />
	{#if hotspotId}
		<input type="hidden" name="hotspotId" value={hotspotId} />
	{/if}

	{#if Object.keys(errors).length > 0}
		<div class="alert alert--error" role="alert">
			<ul class="list-inside list-disc space-y-1">
				{#each Object.entries(errors) as [key, message] (key)}
					<li>{fieldLabels[key] ?? key}: {message}</li>
				{/each}
			</ul>
		</div>
	{/if}

	<section class="surface p-5 sm:p-6">
		<div class="flex items-baseline gap-3 border-b border-charcoal/10 pb-4">
			<span class="font-display text-lg leading-none text-gold-dark">01</span>
			<h3 class="title-sm text-heading">Posisi &amp; tujuan</h3>
		</div>

		<div class="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
			<label class="block">
				<span class="field-label">Tipe</span>
				<select name="type" class="field-input" bind:value={form.type}>
					<option value="navigation">Navigasi</option>
					<option value="information">Informasi</option>
				</select>
			</label>

			<SceneTargetPicker options={targets} bind:value={form.targetSceneId} />

			<label class="block">
				<span class="field-label">Urutan</span>
				<input
					type="number"
					name="sortOrder"
					bind:value={form.sortOrder}
					min="0"
					step="1"
					class="field-input"
				/>
			</label>

			<label class="block">
				<span class="field-label">Yaw (derajat)</span>
				<input
					type="number"
					name="yaw"
					bind:value={form.yaw}
					min="-180"
					max="180"
					step="any"
					class="field-input"
				/>
			</label>

			<label class="block">
				<span class="field-label">Pitch (derajat)</span>
				<input
					type="number"
					name="pitch"
					bind:value={form.pitch}
					min="-90"
					max="90"
					step="any"
					class="field-input"
				/>
			</label>

			<label class="mt-7 flex items-center gap-2.5 text-sm font-medium text-heading">
				<span class="relative h-5 w-5 shrink-0">
					<input
						type="checkbox"
						name="isActive"
						bind:checked={form.isActive}
						class="peer h-full w-full appearance-none rounded-xs border-2 border-heading/70 checked:border-heading checked:bg-heading forced-colors:appearance-auto"
					/>
					<Icon
						name="check"
						strokeWidth={3}
						class="pointer-events-none absolute inset-0 hidden h-full w-full text-paper peer-checked:block forced-colors:hidden!"
					/>
				</span>
				Aktif
			</label>
		</div>

		<div class="mt-5 border-t border-charcoal/10 pt-4">
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div>
					<p class="field-label">Pilih dari panorama</p>
					<p class="field-help mt-1">
						Klik titik pada panorama untuk mengisi yaw/pitch. Geser panorama untuk mencari objek.
					</p>
				</div>
				<button
					type="button"
					class="btn btn--outline btn--sm"
					onclick={() => (pickerOpen = !pickerOpen)}
				>
					<Icon name="map-pin" class="h-3.5 w-3.5" />
					{pickerOpen ? 'Tutup pemilih' : 'Buka pemilih'}
				</button>
			</div>

			{#if pickerOpen}
				<div class="mt-4">
					{#if previewScene}
						{#key previewScene.id}
							<PanoramaViewer
								scenes={[previewScene]}
								sceneId={previewScene.id}
								lang="id"
								pickMode
								compact
								onCoordinatePick={handleCoordinatePick}
							/>
						{/key}
						<p class="field-help mt-2">
							Marker emas menunjukkan koordinat terpilih. Nilai yaw/pitch di atas diperbarui
							otomatis.
						</p>
					{:else}
						<p class="alert alert--warning">
							Scene belum memiliki aset panorama. Hubungkan aset panorama terlebih dahulu di halaman
							edit scene.
						</p>
					{/if}
				</div>
			{/if}
		</div>

		<p class="field-help">
			Scene tujuan wajib diisi untuk hotspot navigasi. Koordinat yaw dan pitch disimpan sebagai
			radian, tetapi diisi dalam derajat.
		</p>
	</section>

	<section class="surface p-5 sm:p-6">
		<div class="flex items-baseline gap-3 border-b border-charcoal/10 pb-4">
			<span class="font-display text-lg leading-none text-gold-dark">02</span>
			<h3 class="title-sm text-heading">Konten hotspot</h3>
		</div>

		<div class="mt-5 grid gap-8 lg:grid-cols-2 lg:gap-10">
			<div>
				<h4 class="meta text-gold-dark">Bahasa Indonesia</h4>
				<label class="mt-4 block">
					<span class="field-label">Label hotspot</span>
					<input
						type="text"
						name="labelId"
						bind:value={form.labelId}
						required
						class="field-input"
						placeholder="Menuju Madya Mandala"
					/>
				</label>
				<label class="mt-4 block">
					<span class="field-label">Judul informasi</span>
					<input
						type="text"
						name="titleId"
						bind:value={form.titleId}
						required
						class="field-input"
					/>
				</label>
				<label class="mt-4 block">
					<span class="field-label">Deskripsi</span>
					<textarea name="bodyId" rows="4" required class="field-input" bind:value={form.bodyId}
					></textarea>
				</label>
			</div>

			<div class="border-t border-charcoal/10 pt-8 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
				<h4 class="meta text-gold-dark">English</h4>
				<label class="mt-4 block">
					<span class="field-label">Hotspot label</span>
					<input
						type="text"
						name="labelEn"
						bind:value={form.labelEn}
						required
						class="field-input"
						placeholder="To Madya Mandala"
					/>
				</label>
				<label class="mt-4 block">
					<span class="field-label">Information title</span>
					<input
						type="text"
						name="titleEn"
						bind:value={form.titleEn}
						required
						class="field-input"
					/>
				</label>
				<label class="mt-4 block">
					<span class="field-label">Description</span>
					<textarea name="bodyEn" rows="4" required class="field-input" bind:value={form.bodyEn}
					></textarea>
				</label>
			</div>
		</div>

		<label class="mt-6 block border-t border-charcoal/10 pt-5">
			<span class="field-label">URL eksternal (opsional)</span>
			<input
				type="url"
				name="externalUrl"
				bind:value={form.externalUrl}
				class="field-input"
				placeholder="https://..."
			/>
		</label>
	</section>

	<div>
		<button type="submit" class="btn btn--primary">
			{submitLabel}
			<Icon name="check" class="h-4 w-4" />
		</button>
	</div>
</form>
