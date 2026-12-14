<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import ConfirmDeleteForm from '#lib/components/admin/ConfirmDeleteForm.svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import { emptyPanoramaAssetFormValues } from '#lib/schemas/scene.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const values = $derived(form?.values ?? emptyPanoramaAssetFormValues);
	const uploadSucceeded = $derived(page.url.searchParams.get('uploaded') === '1');

	let query = $state('');
	let status = $state('');
	const writable = $derived(data.user?.role !== 'reviewer');
	const filtered = $derived(
		data.assets.filter(
			(asset) =>
				(!status || asset.processingStatus === status) &&
				asset.originalPath.toLowerCase().includes(query.trim().toLowerCase())
		)
	);
</script>

<svelte:head>
	<title>Media Panorama | Admin Pura Batuan Kaler 360</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
		<div>
			<p class="eyebrow">Media</p>
			<h1 class="display-lg mt-4 text-heading">Aset panorama</h1>
			<p class="body-copy mt-2">Telusuri panorama 360° dan pilih aset untuk melihat pratinjau.</p>
		</div>
		{#if writable}
			<a href={resolve('admin/media/upload')} class="btn btn--primary btn--sm w-fit">
				<Icon name="upload" class="h-3.5 w-3.5" />
				Upload panorama
			</a>
		{/if}
	</header>
	{#if form?.success || uploadSucceeded}
		<div class="alert alert--success" role="status">
			{uploadSucceeded ? 'Aset panorama berhasil diunggah.' : 'Aset panorama berhasil disimpan.'}
		</div>
	{/if}

	{#if form?.errors?.form}
		<div class="alert alert--error" role="alert">{form.errors.form}</div>
	{/if}

	<section class="grid gap-4">
		<div class="flex flex-wrap items-end gap-3">
			<label class="min-w-0 flex-1 basis-56"
				><span class="field-label">Cari panorama</span><input
					class="field-input"
					type="search"
					placeholder="Nama atau lokasi file"
					bind:value={query}
				/></label
			>
			<label class="grow sm:grow-0"
				><span class="field-label">Status pemrosesan</span><select
					class="field-input"
					bind:value={status}
					><option value="">Semua status</option><option value="processed">Siap</option><option
						value="uploaded">Diunggah</option
					><option value="failed">Gagal</option></select
				></label
			>
		</div>
		<p role="status" class="text-sm text-muted">{filtered.length} dari {data.assets.length} aset</p>
		{#if !filtered.length}<div class="surface p-10 text-center">
				{#if data.assets.length}Panorama tidak ditemukan. <button
						class="btn btn--outline btn--sm"
						onclick={() => {
							query = '';
							status = '';
						}}>Atur ulang</button
					>{:else}Belum ada aset panorama.{/if}
			</div>
		{:else}
			<div class="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
				{#each filtered as asset (asset.id)}
					<article class="surface min-w-0 overflow-hidden" data-testid="asset-row">
						<a
							href={resolve(`admin/media/${asset.id}`)}
							class="block"
							aria-label="Pratinjau {asset.originalPath}"
							><img
								loading="lazy"
								class="aspect-[2/1] w-full bg-sand/30 object-cover"
								src={asset.thumbnailPath}
								alt=""
							/></a
						>
						<div class="p-4">
							<h2 class="truncate text-sm font-semibold text-heading" title={asset.originalPath}>
								<span class="sr-only"
									>{asset.originalPath.slice(0, asset.originalPath.lastIndexOf('/') + 1)}</span
								>{asset.originalPath.split('/').pop()}
							</h2>
							<div
								class="my-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted"
							>
								<span>{asset.width}{asset.height ? ` × ${asset.height}` : ''} px</span>
								<span
									class="badge {asset.processingStatus === 'processed'
										? 'badge--published'
										: 'badge--draft'}"
									>{asset.processingStatus === 'processed'
										? 'Siap'
										: asset.processingStatus === 'failed'
											? 'Gagal'
											: 'Diunggah'}</span
								>
							</div>
							<div class="flex flex-wrap items-center gap-4 border-t border-charcoal/10 pt-3">
								<a
									href={resolve(`admin/media/${asset.id}`)}
									class="inline-flex items-center gap-1.5 text-xs font-semibold text-heading transition-colors hover:text-gold-dark"
								>
									Detail aset
									<Icon name="eye" class="h-3.5 w-3.5" />
								</a>
								{#if writable}<form method="GET" action={resolve('admin/scenes/new')}>
										<input type="hidden" name="asset" value={asset.id} />
										<button
											type="submit"
											class="inline-flex items-center gap-1.5 text-xs font-semibold text-heading transition-colors hover:text-gold-dark"
										>
											Buat scene
											<Icon name="plus" class="h-3.5 w-3.5" />
										</button>
									</form>{/if}<ConfirmDeleteForm
									action="?/delete"
									fields={{ assetId: asset.id }}
									buttonLabel="Hapus"
									buttonClass="inline-flex items-center gap-1.5 text-xs font-semibold text-danger transition-colors hover:text-danger/70"
									buttonTestId="delete-asset"
									confirmTitle="Hapus aset panorama?"
									confirmDescription="Aset dan file panorama akan dihapus permanen. Tindakan ini tidak dapat dibatalkan."
								/>
							</div>
						</div>
					</article>{/each}
			</div>{/if}
	</section>
	{#if writable}<details open={!!form?.values} class="surface p-5">
			<summary class="cursor-pointer font-semibold text-heading">Tambah metadata aset</summary>
			<p class="field-help">Gunakan untuk file panorama 2:1 yang sudah tersimpan di server.</p>
			<form method="POST" action="?/metadata" class="mt-5 grid gap-5 sm:grid-cols-2">
				<label class="block sm:col-span-2">
					<span class="field-label">Path panorama asli</span>
					<input
						type="text"
						name="originalPath"
						value={values.originalPath}
						required
						class="field-input"
						placeholder="/images/panoramas/scene.jpg"
					/>
					{#if form?.errors?.originalPath}<p class="field-error">{form.errors.originalPath}</p>{/if}
				</label>

				<label class="block">
					<span class="field-label">Path thumbnail</span>
					<input
						type="text"
						name="thumbnailPath"
						value={values.thumbnailPath}
						required
						class="field-input"
						placeholder="/images/panoramas/scene-thumb.jpg"
					/>
					{#if form?.errors?.thumbnailPath}<p class="field-error">
							{form.errors.thumbnailPath}
						</p>{/if}
				</label>

				<label class="block">
					<span class="field-label">Path preview (opsional)</span>
					<input
						type="text"
						name="previewPath"
						value={values.previewPath}
						class="field-input"
						placeholder="/images/panoramas/scene-preview.jpg"
					/>
				</label>

				<label class="block">
					<span class="field-label">Proyeksi</span>
					<input
						type="text"
						name="projection"
						value={values.projection}
						required
						class="field-input"
					/>
				</label>

				<label class="block">
					<span class="field-label">Status pemrosesan</span>
					<select name="processingStatus" class="field-input">
						<option value="uploaded" selected={values.processingStatus === 'uploaded'}
							>Uploaded</option
						>
						<option value="processed" selected={values.processingStatus === 'processed'}
							>Processed</option
						>
						<option value="failed" selected={values.processingStatus === 'failed'}>Failed</option>
					</select>
				</label>

				<label class="block">
					<span class="field-label">Lebar (px)</span>
					<input
						type="number"
						name="width"
						value={values.width}
						min="1"
						max="20000"
						required
						class="field-input"
					/>
					{#if form?.errors?.width}<p class="field-error">{form.errors.width}</p>{/if}
				</label>

				<label class="block">
					<span class="field-label">Tinggi (px, opsional)</span>
					<input
						type="number"
						name="height"
						value={values.height}
						min="1"
						max="20000"
						class="field-input"
					/>
					{#if form?.errors?.height}<p class="field-error">{form.errors.height}</p>{/if}
				</label>

				<div class="border-t border-charcoal/10 pt-5 sm:col-span-2">
					<button type="submit" class="btn btn--primary">
						Simpan aset
						<Icon name="check" class="h-4 w-4" />
					</button>
				</div>
			</form>
		</details>{/if}
</div>
