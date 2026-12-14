<script lang="ts">
	import type { GalleryItemAdmin } from '#lib/types/gallery.ts';
	let {
		gallery,
		onchoose
	}: { gallery: GalleryItemAdmin[]; onchoose: (item: GalleryItemAdmin) => void } = $props();
	let dialog: HTMLDialogElement;
	let search = $state('');
	const results = $derived(
		gallery.filter((item) =>
			Object.values(item.translations).some((t) =>
				(t.title + ' ' + t.caption).toLowerCase().includes(search.trim().toLowerCase())
			)
		)
	);
	export function open(): void {
		search = '';
		dialog.showModal();
	}
</script>

<dialog
	bind:this={dialog}
	aria-label="Pilih dari galeri"
	class="m-auto max-h-[88dvh] w-[min(94vw,45rem)] overflow-y-auto rounded-lg bg-paper text-heading backdrop:bg-black/60"
>
	<header class="sticky top-0 grid gap-3 border-b border-line/15 bg-paper p-5">
		<div class="flex items-center justify-between">
			<h2 class="title-sm">Pilih dari galeri</h2>
			<button class="btn btn--outline btn--sm" type="button" onclick={() => dialog.close()}
				>Tutup</button
			>
		</div>
		<p class="text-sm text-body">
			Artikel menyimpan salinan foto. Foto berstatus draf juga terlihat jika artikel ditayangkan.
		</p>
		<input
			type="search"
			class="field-input"
			aria-label="Cari foto"
			placeholder="Cari judul atau keterangan foto"
			bind:value={search}
		/>
	</header>
	<div class="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3">
		{#each results as item (item.id)}
			<button
				type="button"
				class="overflow-hidden rounded-md border border-line/15 text-left hover:border-gold-dark"
				onclick={() => {
					onchoose(item);
					dialog.close();
				}}
			>
				<img src={item.imagePath} alt="" class="aspect-[4/3] w-full object-cover" loading="lazy" />
				<span class="block p-2 text-sm wrap-anywhere"
					>{item.translations.id.title || 'Tanpa judul'}
					{#if item.status === 'draft'}<span class="badge badge--draft">Draf</span>{/if}</span
				></button
			>
		{:else}<p class="col-span-full text-sm">
				{gallery.length
					? 'Tidak ada foto yang cocok.'
					: 'Galeri masih kosong. Unggah gambar dari perangkat.'}
			</p>{/each}
	</div>
</dialog>
