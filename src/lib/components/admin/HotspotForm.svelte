<script lang="ts">
	import { resolve } from '$app/paths';
	import DestinationCoordinates from './DestinationCoordinates.svelte';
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
		points,
		references,
		sourcePublished,
		errors = {},
		sceneId,
		hotspotId,
		action,
		submitLabel,
		panorama
	}: {
		values: HotspotFormValues;
		points: Array<{
			id: string;
			translations: Array<{ locale: Locale; title: string; description: string }>;
			placements: Array<{ scene: { slug: string } }>;
		}>;
		references: Array<{
			id: string;
			source: string;
			targetSceneId: string | null;
			translations: Array<{ locale: Locale; label: string; title: string; description: string }>;
		}>;
		sourcePublished: boolean;
		scenes: Array<{
			id: string;
			panorama: { src: string; width: number } | null;
			translations: Array<{ locale: Locale; title: string }>;
		}>;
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
		informationPointId: 'Bank Informasi',
		createReturn: 'Jalur kembali',
		customArrival: 'Arah saat tiba',
		arrivalYaw: 'Yaw saat tiba',
		arrivalPitch: 'Pitch saat tiba',
		returnYaw: 'Yaw kembali',
		returnPitch: 'Pitch kembali',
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

	let referenceId = $state('');
	const target = $derived(scenes.find((item) => item.id === form.targetSceneId));
	const shared = $derived(form.type === 'information' && !!form.informationPointId);
	const pointOptions = $derived(
		points.map((point) => ({
			id: point.id,
			label:
				(point.translations.find((t) => t.locale === 'id')?.title ?? point.id) +
				(point.placements.length
					? ' · ' + point.placements.map((p) => p.scene.slug).join(', ')
					: '')
		}))
	);
	const navOptions = $derived(
		references
			.filter((ref) => ref.id !== hotspotId)
			.map((ref) => ({
				id: ref.id,
				label:
					(ref.translations.find((t) => t.locale === 'id')?.label ?? ref.id) +
					' · ' +
					ref.source +
					' → ' +
					(targets.find((t) => t.id === ref.targetSceneId)?.label ?? '')
			}))
	);

	function resetDirection(): void {
		form.createReturn = false;
		form.customArrival = false;
		form.arrivalYaw = form.arrivalPitch = form.returnYaw = form.returnPitch = '';
	}

	function selectReference(id: string): void {
		const reference = references.find((item) => item.id === id);
		if (!reference) return;
		resetDirection();
		form.targetSceneId = reference.targetSceneId ?? '';
		for (const text of reference.translations) {
			if (text.locale === 'id') {
				form.labelId = text.label;
				form.titleId = text.title;
				form.bodyId = text.description;
			} else {
				form.labelEn = text.label;
				form.titleEn = text.title;
				form.bodyEn = text.description;
			}
		}
	}

	function selectPoint(id: string): void {
		const point = points.find((item) => item.id === id);
		if (!point) return;
		const local = point.translations.find((t) => t.locale === 'id');
		const english = point.translations.find((t) => t.locale === 'en');
		form.titleId = local?.title ?? '';
		form.titleEn = english?.title ?? '';
		form.bodyId = local?.description ?? '';
		form.bodyEn = english?.description ?? '';
		form.labelId = form.titleId;
		form.labelEn = form.titleEn;
	}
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
				<select
					name="type"
					class="field-input"
					bind:value={form.type}
					onchange={() => {
						referenceId = '';
						form.informationPointId = '';
						form.targetSceneId = '';
						resetDirection();
					}}
				>
					<option value="navigation">Navigasi</option>
					<option value="information">Informasi</option>
				</select>
			</label>

			{#if form.type === 'navigation'}
				<SceneTargetPicker
					options={navOptions}
					label="Salin dari hotspot navigasi"
					placeholder="Cari label atau scene…"
					name="referenceId"
					emptyLabel="Tanpa salinan"
					bind:value={referenceId}
					onchoose={selectReference}
				/>
				<SceneTargetPicker
					options={targets}
					bind:value={form.targetSceneId}
					onchoose={() => {
						referenceId = '';
						resetDirection();
					}}
				/>
			{/if}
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

		{#if form.type === 'navigation'}
			<p class="field-help">
				Salinan mengambil tujuan dan teks. Posisi dan perubahan berikutnya berlaku hanya untuk titik
				ini.
			</p>
			{#if target}
				<div class="mt-5 border-t border-charcoal/10 pt-4">
					<label class="flex items-center gap-2 text-sm text-heading"
						><input type="checkbox" name="customArrival" bind:checked={form.customArrival} /> Atur arah
						pandang saat tiba</label
					>
					{#if form.customArrival}
						<DestinationCoordinates
							kind="arrival"
							panorama={target.panorama}
							bind:yaw={form.arrivalYaw}
							bind:pitch={form.arrivalPitch}
						/>
					{/if}
				</div>
				<div class="mt-5 border-t border-charcoal/10 pt-4">
					<label class="flex items-center gap-2 text-sm text-heading"
						><input
							type="checkbox"
							name="createReturn"
							disabled={!sourcePublished}
							bind:checked={form.createReturn}
						/> Buat hotspot kembali</label
					>
					<p class="field-help">
						{sourcePublished
							? 'Titik kembali dapat diedit secara terpisah di scene tujuan.'
							: 'Tayangkan scene asal untuk mengaktifkan jalur kembali.'}
					</p>
					{#if form.createReturn && sourcePublished}
						<DestinationCoordinates
							kind="return"
							panorama={target.panorama}
							bind:yaw={form.returnYaw}
							bind:pitch={form.returnPitch}
						/>
					{/if}
				</div>
			{/if}
		{/if}
	</section>

	<section class="surface p-5 sm:p-6">
		<div class="flex items-baseline gap-3 border-b border-charcoal/10 pb-4">
			<span class="font-display text-lg leading-none text-gold-dark">02</span>
			<h3 class="title-sm text-heading">Konten hotspot</h3>
		</div>

		{#if form.type === 'information'}
			<div class="mt-4">
				<SceneTargetPicker
					options={pointOptions}
					label="Sumber informasi"
					placeholder="Buat baru atau cari informasi…"
					name="informationPointId"
					emptyLabel="Buat informasi baru"
					bind:value={form.informationPointId}
					onchoose={selectPoint}
				/>
				<p class="field-help">
					{shared
						? 'Judul dan deskripsi mengikuti Bank Informasi. Label dapat disesuaikan untuk titik ini.'
						: 'Judul dan deskripsi baru akan disimpan di Bank Informasi.'}
					<a class="underline" href={resolve('admin/information')}>Kelola Bank Informasi</a>
				</p>
			</div>
		{/if}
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
						readonly={shared}
						bind:value={form.titleId}
						required
						class="field-input"
					/>
				</label>
				<label class="mt-4 block">
					<span class="field-label">Deskripsi</span>
					<textarea
						name="bodyId"
						readonly={shared}
						rows="4"
						required
						class="field-input"
						bind:value={form.bodyId}></textarea>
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
						readonly={shared}
						bind:value={form.titleEn}
						required
						class="field-input"
					/>
				</label>
				<label class="mt-4 block">
					<span class="field-label">Description</span>
					<textarea
						name="bodyEn"
						readonly={shared}
						rows="4"
						required
						class="field-input"
						bind:value={form.bodyEn}></textarea>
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
