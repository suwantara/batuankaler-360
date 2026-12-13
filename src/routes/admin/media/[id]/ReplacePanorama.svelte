<script lang="ts">
	import { onDestroy } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { ALLOWED_IMAGE_LABEL, UPLOAD_LIMITS } from '#lib/upload/limits.ts';
	import type { PageData } from './$types';

	let { asset, usage, serverError }: Pick<PageData, 'asset' | 'usage'> & { serverError?: string } =
		$props();
	const total = $derived(usage.reduce((sum, item) => sum + item.hotspots, 0));
	let previewUrl = $state('');
	let dimensions = $state('');
	let clientError = $state('');
	let uploading = $state(false);

	function releasePreview(): void {
		if (previewUrl) URL.revokeObjectURL(previewUrl);
	}

	onDestroy(releasePreview);

	function selectFile(file?: File): void {
		clientError = '';
		dimensions = '';
		releasePreview();
		previewUrl = '';
		if (file && file.size > UPLOAD_LIMITS.original) {
			clientError = 'Ukuran foto melebihi batas 50 MB.';
			return;
		}
		if (file) previewUrl = URL.createObjectURL(file);
	}

	function checkImage(event: Event): void {
		const image = event.currentTarget;
		if (!(image instanceof HTMLImageElement)) return;
		const { naturalWidth: width, naturalHeight: height } = image;
		if (width < 2000 || Math.abs(width / height - 2) > 0.08) {
			clientError = 'Gunakan foto 360 dengan rasio 2:1 dan lebar minimal 2000 piksel.';
			return;
		}
		dimensions = `${width} × ${height} px`;
	}

	function resize(image: HTMLImageElement, width: number): Promise<Blob> {
		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = Math.round((width * image.naturalHeight) / image.naturalWidth);
		const context = canvas.getContext('2d');
		if (!context) throw new Error('Canvas unavailable');
		context.drawImage(image, 0, 0, width, canvas.height);
		return new Promise((resolve, reject) =>
			canvas.toBlob(
				(blob) => (blob ? resolve(blob) : reject(new Error('JPEG encoding failed'))),
				'image/jpeg',
				0.9
			)
		);
	}

	const submit: SubmitFunction = async ({ formElement, formData, cancel }) => {
		const image = formElement.querySelector('img[data-new]');
		if (uploading || !dimensions || !(image instanceof HTMLImageElement)) return cancel();
		uploading = true;
		try {
			formData.set('preview', await resize(image, 1600), 'preview.jpg');
			if (formData.get('mode') === 'regenerate')
				formData.set('thumbnail', await resize(image, 480), 'thumbnail.jpg');
		} catch {
			clientError = 'Gagal membuat pratinjau. Pilih ulang foto.';
			uploading = false;
			return cancel();
		}
		return async ({ update, result }) => {
			try {
				if (result.type === 'success') selectFile();
				await update({ navigate: false });
			} finally {
				uploading = false;
			}
		};
	};
</script>

<section class="surface p-5 sm:p-6" aria-labelledby="replace-title">
	<div class="flex items-baseline gap-3 border-b border-charcoal/10 pb-4">
		<span class="font-display text-lg leading-none text-gold-dark">01</span>
		<div>
			<h2 class="title-sm text-heading" id="replace-title">Ganti foto 360°</h2>
			<p class="field-help">
				Gunakan foto hasil edit dengan orientasi dan horizon yang sama agar posisi hotspot tetap
				sesuai.
			</p>
		</div>
	</div>
	<form
		method="POST"
		action="?/replace"
		enctype="multipart/form-data"
		use:enhance={submit}
		onreset={() => selectFile()}
	>
		<fieldset disabled={uploading} class="mt-5 flex min-w-0 flex-col gap-4">
			<label>
				<span class="field-label">Foto panorama baru</span>
				<input
					class="field-input"
					type="file"
					name="original"
					required
					accept=".jpg,.jpeg,.webp,.png"
					onchange={(e) => selectFile(e.currentTarget.files?.[0])}
				/>
				<span class="field-help"
					>{ALLOWED_IMAGE_LABEL}, maksimal {UPLOAD_LIMITS.original / 1024 / 1024} MB. Rasio 2:1, lebar
					minimal 2000 piksel.</span
				>
			</label>
			{#if previewUrl}
				<div class="grid gap-4 sm:grid-cols-2">
					<figure>
						<img
							class="aspect-[2/1] w-full bg-sand object-contain"
							src={asset.originalPath}
							alt="Panorama saat ini"
						/>
						<figcaption class="field-help">Saat ini · {asset.width} px</figcaption>
					</figure>
					<figure>
						<img
							class="aspect-[2/1] w-full bg-sand object-contain"
							data-new
							src={previewUrl}
							alt="Panorama baru"
							onload={checkImage}
							onerror={() => (clientError = 'Foto tidak dapat dibaca.')}
						/>
						<figcaption class="field-help">Foto baru · {dimensions}</figcaption>
					</figure>
				</div>
				<fieldset class="flex flex-col gap-2 text-sm">
					<legend class="field-label">Thumbnail</legend>
					<label
						><input type="radio" name="mode" value="keep" checked /> Pertahankan thumbnail saat ini</label
					>
					<label
						><input type="radio" name="mode" value="regenerate" /> Buat ulang dari foto baru</label
					>
				</fieldset>
				<p class="text-sm text-muted">
					Foto dan pratinjau akan diganti di semua tempat yang memakai aset ini. {usage.length} scene
					dan {total} hotspot tetap tersimpan.
					{#if usage.length}Scene terkait: {usage.map((item) => item.slug).join(', ')}.{/if}
				</p>
			{/if}
			{#if clientError || serverError}<p role="alert" class="field-error">
					{clientError || serverError}
				</p>{/if}
			{#if previewUrl}
				<div class="flex flex-wrap gap-3">
					<button
						type="submit"
						class="btn btn--primary btn--sm"
						disabled={!dimensions || !!clientError}
						>{uploading ? 'Mengunggah…' : 'Ganti panorama'}</button
					>
					<button type="reset" class="btn btn--outline btn--sm">Batal</button>
				</div>
			{/if}
		</fieldset>
	</form>
</section>
