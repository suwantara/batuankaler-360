<script lang="ts">
	import { tick } from 'svelte';
	import { hotspotFormSchema, emptyHotspotFormValues } from '#lib/schemas/scene.ts';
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
		locationName,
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
		locationName: string;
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
			panorama: { src: string; width: number; thumbnail: string } | null;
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
	const steps = ['Posisi', 'Jenis', 'Detail', 'Periksa'];
	// svelte-ignore state_referenced_locally
	let step = $state(hotspotId ? 4 : 1);
	let placed = $state(false);
	let hint = $state('');
	let heading: HTMLHeadingElement;
	let manualRevision = $state(0);
	let drafts: Partial<Record<HotspotFormValues['type'], HotspotFormValues>> = {};

	const valuesSignature = $derived(JSON.stringify(values));
	let lastValuesSignature: string | undefined;

	$effect(() => {
		const signature = valuesSignature;

		if (signature === lastValuesSignature) return;

		lastValuesSignature = signature;
		form = { ...values };
		placed = !!hotspotId || Object.keys(errors).length > 0;
		step = Object.keys(errors).length ? 3 : hotspotId ? 4 : 1;
		drafts = {};
	});

	const previewScene = $derived(
		panorama
			? ({
					id: panorama.src,
					slug: 'preview',
					panorama: { src: panorama.src, thumbnail: '', width: panorama.width },
					initialView: {
						yaw: degreesToRadians(parseCoordinate(form.yaw ?? '')),
						pitch: degreesToRadians(parseCoordinate(form.pitch ?? '')),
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
		placed = true;
		hint = '';
		form.yaw = formatDegrees(radiansToDegrees(coords.yaw), 2);
		form.pitch = formatDegrees(radiansToDegrees(coords.pitch), 2);
	}

	const fieldLabels: Record<string, string> = {
		form: 'Form',
		type: 'Jenis titik',
		targetSceneId: 'Lokasi tujuan',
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
		labelId: 'Nama titik di foto',
		titleId: 'Nama objek',
		bodyId: 'Keterangan',
		labelEn: 'Nama titik bahasa Inggris',
		titleEn: 'Judul bahasa Inggris',
		bodyEn: 'Keterangan bahasa Inggris',
		externalUrl: 'URL eksternal'
	};

	const targets = $derived(
		scenes.map((scene) => ({
			id: scene.id,
			thumbnail: scene.panorama?.thumbnail,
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
		if (!point) {
			form.labelId = form.titleId = form.bodyId = form.labelEn = form.titleEn = form.bodyEn = '';
			return;
		}
		const local = point.translations.find((t) => t.locale === 'id');
		const english = point.translations.find((t) => t.locale === 'en');
		form.titleId = local?.title ?? '';
		form.titleEn = english?.title ?? '';
		form.bodyId = local?.description ?? '';
		form.bodyEn = english?.description ?? '';
		form.labelId = form.titleId;
		form.labelEn = form.titleEn;
	}

	const kind = $derived(
		form.type === 'navigation'
			? 'Titik perpindahan'
			: form.type === 'external'
				? 'Tautan'
				: 'Titik informasi'
	);
	const destination = $derived(targets.find((t) => t.id === form.targetSceneId));
	const validPosition = $derived(placed && validAngle(form.yaw, 180) && validAngle(form.pitch, 90));
	function validAngle(value: string | number | undefined, limit: number): boolean {
		return value !== '' && Number.isFinite(Number(value)) && Math.abs(Number(value)) <= limit;
	}
	function changePosition(): void {
		placed = true;
		manualRevision++;
	}
	async function go(next: number): Promise<void> {
		hint = '';
		step = next;
		await tick();
		heading?.focus({ preventScroll: true });
		heading?.scrollIntoView({ block: 'nearest' });
	}
	function chooseType(type: HotspotFormValues['type']): void {
		if (form.type !== type) {
			drafts[form.type] = { ...form };
			const { yaw, pitch, sortOrder, isActive } = form;
			form = { ...(drafts[type] ?? emptyHotspotFormValues), type, yaw, pitch, sortOrder, isActive };
			referenceId = '';
		}
		void go(3);
	}
	function chooseTarget(id: string): void {
		resetDirection();
		referenceId = '';
		const scene = scenes.find((item) => item.id === id);
		const local = scene?.translations.find((t) => t.locale === 'id')?.title ?? '';
		const en = scene?.translations.find((t) => t.locale === 'en')?.title ?? local;
		form.titleId = local;
		form.titleEn = en;
		form.bodyId = form.labelId = local ? ('Menuju ' + local).slice(0, 200) : '';
		form.bodyEn = form.labelEn = en ? ('To ' + en).slice(0, 200) : '';
	}
	const fields = $derived.by(() => {
		const {
			customArrival,
			createReturn,
			isActive,
			arrivalYaw,
			arrivalPitch,
			returnYaw,
			returnPitch,
			...rest
		} = form;
		return {
			...rest,
			sceneId,
			labelId: form.labelId.trim() || form.titleId,
			titleEn: form.titleEn.trim() || form.titleId,
			bodyEn: form.bodyEn.trim() || form.bodyId,
			labelEn: form.labelEn.trim() || form.titleEn.trim() || form.labelId.trim() || form.titleId,
			...(isActive ? { isActive: 'on' } : {}),
			...(customArrival ? { customArrival: 'on', arrivalYaw, arrivalPitch } : {}),
			...(createReturn ? { createReturn: 'on', returnYaw, returnPitch } : {})
		};
	});
	function review(): void {
		if (form.type === 'navigation' && !target) {
			hint = 'Pilih lokasi tujuan terlebih dahulu.';
			return;
		}
		if (!validPosition) {
			void go(1);
			return;
		}
		if (!form.titleId.trim() || !form.bodyId.trim()) {
			hint = 'Isi nama dan keterangan objek terlebih dahulu.';
			return;
		}
		const checked = hotspotFormSchema.safeParse(fields);
		if (!checked.success) {
			const key = String(checked.error.issues[0].path[0]);
			hint = 'Periksa ' + (fieldLabels[key] ?? key) + ' di pengaturan lanjutan.';
			return;
		}
		void go(4);
	}
</script>

<form
	method="POST"
	{action}
	class="flex flex-col gap-5"
	onsubmit={(event) => {
		if (step !== 4) event.preventDefault();
	}}
>
	<ol aria-label="Langkah pengisian" class="grid grid-cols-4 gap-2">
		{#each steps as label, i (label)}
			<li
				aria-current={step === i + 1 ? 'step' : undefined}
				class="border-t-[3px] pt-2 text-xs sm:text-sm {step >= i + 1
					? 'border-gold-dark font-semibold text-heading'
					: 'border-line/15 text-muted'}"
			>
				<span class="mr-1">{i + 1}</span>{label}
			</li>
		{/each}
	</ol>
	{#if Object.keys(errors).length}
		<div class="alert alert--error" role="alert">
			{#each Object.entries(errors) as [key, message] (key)}<p>
					{fieldLabels[key] ?? key}: {message}
				</p>{/each}
		</div>
	{/if}
	<h3 tabindex="-1" bind:this={heading} class="title-sm scroll-mt-32 text-heading outline-none">
		{step === 1
			? 'Di mana titik ini akan diletakkan?'
			: step === 2
				? 'Apa yang ingin Anda tambahkan?'
				: step === 3
					? form.type === 'navigation'
						? 'Ke mana pengunjung akan berpindah?'
						: 'Apa yang ingin ditampilkan?'
					: 'Periksa sebelum menyimpan'}
	</h3>
	{#if step === 1}
		{#if previewScene}
			<p class="text-sm text-muted">
				Geser foto {locationName} untuk melihat sekeliling. Ketuk objek atau jalan yang ingin diberi tanda.
			</p>
			{#key manualRevision}
				<PanoramaViewer
					scenes={[previewScene]}
					sceneId={previewScene.id}
					lang="id"
					pickMode
					compact
					showInitialMarker={validPosition}
					onCoordinatePick={handleCoordinatePick}
				/>
			{/key}
		{:else}
			<p class="alert alert--warning">
				Foto 360° belum tersedia. Tambahkan foto di halaman lokasi atau isi posisi secara manual.
			</p>
		{/if}
		<div class="flex flex-wrap items-start justify-between gap-3">
			<p role="status" class="flex items-center gap-2 text-sm font-medium text-heading">
				<Icon name={validPosition ? 'check' : 'map-pin'} />{validPosition
					? 'Posisi dipilih. Ketuk lagi untuk memindahkan tanda.'
					: 'Pilih posisi untuk melanjutkan.'}
			</p>
			<details class="text-sm text-muted">
				<summary class="cursor-pointer">Atur posisi secara manual</summary>
				<div class="mt-2 grid grid-cols-2 gap-3">
					<label
						>Yaw (°)<input
							name="yaw"
							class="field-input"
							type="number"
							min="-180"
							max="180"
							step="any"
							bind:value={form.yaw}
							onchange={changePosition}
						/></label
					>
					<label
						>Pitch (°)<input
							name="pitch"
							class="field-input"
							type="number"
							min="-90"
							max="90"
							step="any"
							bind:value={form.pitch}
							onchange={changePosition}
						/></label
					>
				</div>
				<button class="btn btn--outline btn--sm mt-2" type="button" onclick={changePosition}
					>Gunakan posisi ini</button
				>
			</details>
		</div>
	{:else if step === 2}
		<div class="grid gap-4 sm:grid-cols-2">
			{#each ['information', 'navigation'] as item (item)}
				{@const info = item === 'information'}
				<button
					type="button"
					class="surface flex flex-col items-start gap-2 p-5 text-left text-heading hover:border-gold-dark hover:bg-gold/10"
					onclick={() => chooseType(info ? 'information' : 'navigation')}
				>
					<span class="mb-2 rounded-full bg-heading p-3 text-paper"
						><Icon name={info ? 'info' : 'arrow-right'} /></span
					>
					<strong>{info ? 'Titik informasi' : 'Titik perpindahan'}</strong>
					<span class="text-sm leading-relaxed text-muted"
						>{info
							? 'Jelaskan bangunan atau objek, misalnya Bale Gong.'
							: 'Ajak pengunjung ke lokasi lain, misalnya halaman depan.'}</span
					>
				</button>
			{/each}
		</div>
	{:else if step === 3}
		{#if form.type === 'information'}
			<SceneTargetPicker
				options={pointOptions}
				label="Sumber informasi"
				name="informationPointId"
				placeholder="Cari di Bank Informasi…"
				emptyLabel="Buat informasi baru"
				bind:value={form.informationPointId}
				onchoose={selectPoint}
			/>
			{#if shared}
				<div class="rounded-md bg-heading/5 p-4 text-sm text-heading">
					<strong class="wrap-anywhere">{form.titleId}</strong>
					<p class="mt-2 wrap-anywhere whitespace-pre-line">{form.bodyId}</p>
					<p class="mt-3 text-muted">
						Isi ini dipakai bersama. <a
							class="underline"
							href={resolve('admin/information')}
							target="_blank"
							rel="noreferrer">Ubah di Bank Informasi</a
						>
					</p>
				</div>
				<button
					class="btn btn--outline btn--sm w-fit"
					type="button"
					onclick={() => {
						form.informationPointId = '';
						selectPoint('');
					}}>Buat informasi baru</button
				>
			{:else}
				<div class="flex flex-col gap-4 border-t border-line/15 pt-4">
					<p class="text-sm text-muted">
						Atau tulis informasi baru. Setelah disimpan, informasi ini bisa dipakai di lokasi lain.
					</p>
					<label
						><span class="field-label">Nama objek</span><input
							name="titleId"
							class="field-input"
							maxlength="200"
							bind:value={form.titleId}
							placeholder="Contoh: Bale Gong"
						/></label
					>
					<label
						><span class="field-label">Keterangan</span><textarea
							class="field-input"
							name="bodyId"
							rows="4"
							maxlength="5000"
							bind:value={form.bodyId}></textarea></label
					>
				</div>
			{/if}
		{:else if form.type === 'navigation'}
			<SceneTargetPicker
				label="Lokasi tujuan"
				options={targets}
				bind:value={form.targetSceneId}
				onchoose={chooseTarget}
			/>
			{#if target?.panorama}
				<div class="flex items-center gap-3 rounded-md bg-heading/5 p-3">
					<img
						src={target.panorama.thumbnail}
						alt=""
						class="h-16 w-28 rounded-xs object-cover"
					/><strong class="min-w-0 wrap-anywhere text-heading">{destination?.label}</strong>
				</div>
			{/if}
			<details>
				<summary class="cursor-pointer text-sm text-heading"
					>Gunakan titik perpindahan yang sudah ada</summary
				>
				<div class="mt-3">
					<SceneTargetPicker
						options={navOptions}
						label="Salin dari hotspot navigasi"
						placeholder="Cari nama titik…"
						name="referenceId"
						emptyLabel="Tanpa salinan"
						bind:value={referenceId}
						onchoose={selectReference}
					/>
				</div>
				<p class="field-help">Tujuan dan teks disalin. Posisi di foto ini tetap sama.</p>
			</details>
		{/if}
		{#if form.type !== 'navigation' || target}
			<label
				><span class="field-label">Nama titik di foto</span><input
					class="field-input"
					name="labelId"
					maxlength="200"
					bind:value={form.labelId}
					placeholder={form.titleId || 'Mengikuti nama objek'}
				/></label
			>
		{/if}
		<details class="border-t border-line/15 pt-4" open={!!Object.keys(errors).length}>
			<summary class="cursor-pointer font-medium text-heading">Pengaturan lanjutan</summary>
			{#if form.type === 'navigation' && target}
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
						/> Buat jalan kembali</label
					>
					<p class="field-help">
						{sourcePublished
							? 'Titik kembali dapat diedit secara terpisah di lokasi tujuan.'
							: 'Tayangkan lokasi asal untuk mengaktifkan jalur kembali.'}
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
			<div class="mt-4 grid gap-4 sm:grid-cols-2">
				<label
					><span class="field-label">Urutan</span><input
						type="number"
						name="sortOrder"
						class="field-input"
						min="0"
						max="10000"
						bind:value={form.sortOrder}
					/></label
				>
				<label
					><span class="field-label">URL eksternal (opsional)</span><input
						type="url"
						name="externalUrl"
						class="field-input"
						bind:value={form.externalUrl}
					/></label
				>
				<label
					><span class="field-label">Nama titik bahasa Inggris</span><input
						class="field-input"
						name="labelEn"
						maxlength="200"
						bind:value={form.labelEn}
					/></label
				>
				{#if !shared}
					<label
						><span class="field-label">Judul bahasa Inggris</span><input
							class="field-input"
							name="titleEn"
							maxlength="200"
							bind:value={form.titleEn}
						/></label
					>
					<label class="sm:col-span-2"
						><span class="field-label">Keterangan bahasa Inggris</span><textarea
							class="field-input"
							rows="3"
							name="bodyEn"
							maxlength="5000"
							bind:value={form.bodyEn}></textarea></label
					>
				{/if}
			</div>
		</details>
	{:else}
		{#each Object.entries(fields) as [name, value] (name)}<input
				type="hidden"
				{name}
				{value}
			/>{/each}
		{#if hotspotId}<input type="hidden" name="hotspotId" value={hotspotId} />{/if}
		<div class="divide-y divide-line/15 rounded-md border border-line/15 px-4 text-sm">
			{#each [['Posisi', locationName], ['Jenis', kind], ['Detail', fields.labelId]] as row, i (row[0])}
				<div class="flex items-center justify-between gap-3 py-3">
					<div class="min-w-0">
						<span class="text-muted">{row[0]}</span>
						<p class="font-semibold wrap-anywhere text-heading">{row[1]}</p>
					</div>
					<button
						type="button"
						class="py-2 font-semibold text-gold-dark underline"
						aria-label="Ubah {row[0]}"
						onclick={() => go(i + 1)}>Ubah</button
					>
				</div>
			{/each}
		</div>
		{#if form.type === 'navigation'}
			<p class="text-sm text-heading">
				Lokasi tujuan: {destination?.label ?? 'Belum dipilih'}{form.createReturn
					? ' · Buat jalan kembali'
					: ''}{form.customArrival ? ' · Arah tiba khusus' : ''}
			</p>
		{:else}
			<div class="text-sm text-heading">
				<strong class="wrap-anywhere">{form.titleId}</strong>
				<p class="mt-1 wrap-anywhere whitespace-pre-line">{form.bodyId}</p>
			</div>
			{#if !form.titleEn.trim() || !form.bodyEn.trim()}<p class="field-help">
					Terjemahan yang kosong akan memakai teks Indonesia. Anda dapat menambahkannya di
					Pengaturan lanjutan.
				</p>{/if}
		{/if}
		<label class="flex items-center gap-2.5 text-sm font-medium text-heading">
			<span class="relative h-5 w-5 shrink-0">
				<input
					type="checkbox"
					bind:checked={form.isActive}
					class="peer h-full w-full appearance-none rounded-xs border-2 border-heading/70 checked:border-heading checked:bg-heading forced-colors:appearance-auto"
				/>
				<Icon
					name="check"
					strokeWidth={3}
					class="pointer-events-none absolute inset-0 hidden h-full w-full text-paper peer-checked:block forced-colors:hidden!"
				/>
			</span>
			Tampilkan kepada pengunjung
		</label>
	{/if}
	{#if hint}<p class="alert alert--warning" role="alert">{hint}</p>{/if}
	<div class="flex flex-wrap items-center justify-between gap-3 border-t border-line/15 pt-4">
		{#if step > 1}
			<button type="button" class="btn btn--outline btn--sm" onclick={() => go(step - 1)}
				><Icon name="arrow-left" class="h-4 w-4" />Kembali</button
			>
		{/if}
		{#if step === 1}
			<button
				type="button"
				class="btn btn--primary ml-auto"
				disabled={!validPosition}
				onclick={() => go(2)}>Lanjutkan <Icon name="arrow-right" class="h-4 w-4" /></button
			>
		{:else if step === 3}
			<button type="button" class="btn btn--primary" onclick={review}
				>Periksa titik <Icon name="arrow-right" class="h-4 w-4" /></button
			>
		{:else if step === 4}
			<button type="submit" class="btn btn--primary"
				>{submitLabel} <Icon name="check" class="h-4 w-4" /></button
			>
		{/if}
	</div>
</form>
