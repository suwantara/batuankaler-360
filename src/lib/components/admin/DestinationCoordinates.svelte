<script lang="ts">
	import PanoramaViewer from '#lib/components/tour/PanoramaViewer.svelte';
	import {
		degreesToRadians,
		formatDegrees,
		parseCoordinate,
		radiansToDegrees
	} from '#lib/tour/coordinates.ts';
	import type { TourScene } from '#lib/tour/scenes.ts';
	let {
		panorama,
		kind,
		yaw = $bindable(),
		pitch = $bindable()
	}: {
		panorama: { src: string; width: number } | null;
		kind: 'arrival' | 'return';
		yaw: string;
		pitch: string;
	} = $props();
	let open = $state(false);
	const label = $derived(kind === 'arrival' ? 'arah saat tiba' : 'titik kembali');
	const preview = $derived(
		panorama
			? ({
					id: panorama.src,
					slug: 'destination',
					panorama: { ...panorama, thumbnail: '' },
					initialView: {
						yaw: degreesToRadians(parseCoordinate(yaw)),
						pitch: degreesToRadians(parseCoordinate(pitch)),
						fov: Math.PI / 2
					},
					translations: { id: { title: '', description: '' }, en: { title: '', description: '' } },
					hotspots: []
				} satisfies TourScene)
			: null
	);
	function pick(coords: { yaw: number; pitch: number }): void {
		yaw = formatDegrees(radiansToDegrees(coords.yaw), 2);
		pitch = formatDegrees(radiansToDegrees(coords.pitch), 2);
	}
</script>

<div class="mt-3 grid gap-3 sm:grid-cols-2">
	<label
		><span class="field-label">Yaw {label} (°)</span>
		<input
			class="field-input"
			type="number"
			min="-180"
			max="180"
			step="any"
			required
			name="{kind}Yaw"
			bind:value={yaw}
		/></label
	>
	<label
		><span class="field-label">Pitch {label} (°)</span>
		<input
			class="field-input"
			type="number"
			min="-90"
			max="90"
			step="any"
			required
			name="{kind}Pitch"
			bind:value={pitch}
		/></label
	>
</div>
{#if preview}
	<button
		class="btn btn--outline btn--sm mt-3 max-w-full whitespace-normal!"
		type="button"
		aria-expanded={open}
		onclick={() => (open = !open)}>{open ? 'Tutup pemilih' : 'Pilih'} {label}</button
	>
	{#if open}
		<p class="field-help">Geser panorama tujuan lalu ketuk untuk menentukan {label}.</p>
		{#key preview.id}<PanoramaViewer
				scenes={[preview]}
				sceneId={preview.id}
				lang="id"
				pickMode
				compact
				onCoordinatePick={pick}
			/>{/key}
	{/if}
{/if}
