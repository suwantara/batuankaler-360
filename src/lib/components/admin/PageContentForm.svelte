<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/ui/Icon.svelte';
	import type { SitePageKind } from '#lib/site-pages.ts';
	import type { SitePageBlockFormValues, SitePageFormValues } from '#lib/schemas/site-page.ts';
	import VisitField from './VisitField.svelte';

	let {
		values,
		errors = {},
		action,
		pageId,
		revision,
		kind
	}: {
		values: SitePageFormValues;
		errors?: Record<string, string>;
		action: string;
		pageId: string;
		revision: boolean;
		kind: SitePageKind;
	} = $props();

	type BlockDraft = SitePageBlockFormValues & { key: string };
	type PageDraft = Omit<SitePageFormValues, 'blocks'> & { blocks: BlockDraft[] };

	let nextKey = 0;

	function withKeys(blocks: SitePageBlockFormValues[]): BlockDraft[] {
		return blocks.map((block) => ({
			...block,
			key: block.id ?? `new-${nextKey++}`
		}));
	}

	// Local editable copy of server values; reset only when the server sends a different page.
	// svelte-ignore state_referenced_locally
	let form = $state<PageDraft>({ ...values, blocks: withKeys(values.blocks) });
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
		form = { ...values, blocks: withKeys(values.blocks) };
	});

	const blocksPayload = $derived(JSON.stringify(form.blocks));
	const blockError = $derived(
		Object.entries(errors).find(([key]) => key === 'blocks' || key.startsWith('blocks.'))?.[1] ?? ''
	);
	const sectionTitle = $derived(
		kind === 'index' ? 'Daftar area' : kind === 'gallery' ? 'Item galeri' : 'Artikel'
	);
	const sectionDescription = $derived(
		kind === 'index'
			? 'Setiap bagian menjadi satu baris area bernomor.'
			: kind === 'gallery'
				? 'Teks ini hanya tampil bila belum ada foto galeri yang tayang.'
				: 'Susun konten sebagai bagian-bagian yang berurutan. Kutipan dan sumber opsional.'
	);
	const addLabel = $derived(
		kind === 'index' ? 'Tambah area' : kind === 'gallery' ? 'Tambah item' : 'Tambah bagian'
	);
	const emptyLabel = $derived(
		kind === 'index'
			? 'Belum ada area.'
			: kind === 'gallery'
				? 'Belum ada item galeri.'
				: 'Belum ada bagian artikel.'
	);
	const itemLabel = $derived(kind === 'index' ? 'Area' : kind === 'gallery' ? 'Galeri' : 'Bagian');

	function addBlock(): void {
		form.blocks.push({
			id: null,
			type: 'section',
			headingId: '',
			bodyId: '',
			headingEn: '',
			bodyEn: '',
			key: `new-${nextKey++}`
		});
	}

	function removeBlock(index: number): void {
		form.blocks.splice(index, 1);
	}

	function moveBlock(index: number, direction: number): void {
		const target = index + direction;

		if (target < 0 || target >= form.blocks.length) return;

		const [block] = form.blocks.splice(index, 1);
		if (block) form.blocks.splice(target, 0, block);
	}

	function headingLabel(type: SitePageBlockFormValues['type']): string {
		if (kind === 'index') return 'Nama area';
		if (kind === 'gallery') return 'Judul foto';
		if (type === 'quote') return 'Judul kutipan (opsional)';
		if (type === 'source') return 'Judul sumber (opsional)';
		if (type === 'photo') return 'Deskripsi visual foto';
		if (type === 'editor') return 'Catatan internal';
		return 'Subjudul';
	}

	function bodyLabel(type: SitePageBlockFormValues['type']): string {
		if (kind === 'index') return 'Deskripsi area';
		if (kind === 'gallery') return 'Keterangan foto';
		if (type === 'quote') return 'Kutipan';
		if (type === 'source') return 'Isi sumber';
		if (type === 'photo') return 'Keterangan dan kredit foto';
		if (type === 'editor') return 'Isi catatan';
		return 'Isi bagian';
	}

	function typeHint(type: SitePageBlockFormValues['type']): string {
		if (kind === 'index') return 'Tampil sebagai baris area bernomor.';
		if (kind === 'gallery') return 'Tampil sebagai kartu dokumentasi.';
		if (type === 'quote') return 'Tampil sebagai kutipan besar dengan garis emas.';
		if (type === 'source') return 'Tampil sebagai catatan sumber di akhir artikel.';
		if (type === 'photo') return 'Cantumkan asal foto dan nama fotografer jika diketahui.';
		if (type === 'editor') return 'Hanya terlihat oleh pengelola.';
		return 'Pisahkan paragraf dengan satu baris kosong.';
	}
</script>

<form method="POST" {action} class="flex flex-col gap-5">
	<input type="hidden" name="pageId" value={pageId} /><input
		type="hidden"
		name="blocks"
		value={blocksPayload}
	/>

	{#if errors.form}
		<div class="alert alert--error" role="alert">{errors.form}</div>
	{/if}

	<section class="surface p-5 sm:p-6">
		<div class="flex items-baseline gap-3 border-b border-charcoal/10 pb-4">
			<span class="font-display text-lg leading-none text-gold-dark">01</span>
			<h2 class="title-sm text-heading">Judul dan pengantar</h2>
		</div>

		<div class="mt-5 max-w-md">
			<label class="block">
				<span class="field-label">Status</span>
				<select name="status" class="field-input" bind:value={form.status}>
					<option value="draft">Draf</option>
					<option value="published">Tayang</option>
				</select>
				<span class="field-help"
					>{revision
						? 'Simpan sebagai Draf selama peninjauan. Pilih Tayang untuk mengganti artikel lama.'
						: 'Halaman hanya tampil di publik setelah status Tayang.'}</span
				>
				{#if errors.status}<p class="field-error">{errors.status}</p>{/if}
			</label>
		</div>

		<div class="mt-6 grid gap-5">
			<div>
				<h3 class="meta text-gold-dark">Bahasa Indonesia</h3>
				<div class="mt-4 flex flex-col gap-4">
					<VisitField
						name="eyebrowId"
						label="Teks kecil di atas judul"
						bind:value={form.eyebrowId}
						error={errors.eyebrowId}
						placeholder={kind === 'index' ? 'Area' : 'Galeri'}
					/>
					<VisitField
						name="titleId"
						label="Judul halaman"
						bind:value={form.titleId}
						error={errors.titleId}
					/>
					<VisitField
						name="descriptionId"
						label="Paragraf pembuka"
						bind:value={form.descriptionId}
						error={errors.descriptionId}
						multiline
						rows={4}
						hint="Tampil sebagai paragraf pembuka di bawah judul."
					/>
					<VisitField
						name="verificationNoteId"
						label="Catatan untuk pengunjung"
						bind:value={form.verificationNoteId}
						error={errors.verificationNoteId}
						placeholder="Contoh: Konten telah diverifikasi pengelola, November 2026."
					/>
				</div>
			</div>

			<details
				open={!!(
					errors.titleEn ||
					errors.eyebrowEn ||
					errors.descriptionEn ||
					errors.verificationNoteEn
				)}
			>
				<summary class="cursor-pointer font-medium text-heading"
					>Terjemahan Inggris (opsional)</summary
				>
				<div class="mt-4 flex flex-col gap-4">
					<VisitField
						name="eyebrowEn"
						label="Label above the title"
						bind:value={form.eyebrowEn}
						error={errors.eyebrowEn}
					/>
					<VisitField
						name="titleEn"
						label="Title (EN)"
						bind:value={form.titleEn}
						error={errors.titleEn}
					/>
					<VisitField
						name="descriptionEn"
						label="Description (EN)"
						bind:value={form.descriptionEn}
						error={errors.descriptionEn}
						multiline
						rows={4}
						hint="If empty, visitors in English will see the Indonesian version."
					/>
					<VisitField
						name="verificationNoteEn"
						label="Verification note (EN)"
						bind:value={form.verificationNoteEn}
						error={errors.verificationNoteEn}
						placeholder="Example: Content verified by the management, November 2026."
					/>
				</div>
			</details>
		</div>
	</section>

	{#if kind !== 'index'}<details class="surface" open={!!blockError}>
			<summary class="cursor-pointer p-5 text-sm font-semibold text-heading"
				>Teks cadangan saat galeri kosong</summary
			>
			<section class="px-5 pb-5">
				<div class="flex items-baseline gap-3 border-b border-charcoal/10 pb-4">
					<span class="font-display text-lg leading-none text-gold-dark">02</span>
					<div>
						<h2 class="title-sm text-heading">{sectionTitle}</h2>
						<p class="field-help">{sectionDescription}</p>
					</div>
				</div>

				{#if blockError}
					<div class="alert alert--error mt-4" role="alert">
						Periksa bagian artikel: {blockError}
					</div>
				{/if}

				{#if form.blocks.length === 0}
					<div class="surface surface--sand mt-5 flex flex-col items-center px-5 py-10 text-center">
						<Icon name="file" class="h-6 w-6 text-heading/25" />
						<p class="mt-3 text-sm text-muted">{emptyLabel}</p>
						<button type="button" class="btn btn--outline btn--sm mt-4" onclick={addBlock}>
							<Icon name="plus" class="h-3.5 w-3.5" />
							{addLabel}
						</button>
					</div>
				{:else}
					<div class="mt-5 flex flex-col gap-4">
						{#each form.blocks as block, index (block.key)}
							<article class="surface--sand rounded-md border border-heading/10 p-4 sm:p-5">
								<div class="flex flex-wrap items-center justify-between gap-3">
									<div class="flex flex-wrap items-center gap-2">
										<span class="meta text-[0.65rem] text-muted">
											{itemLabel}
											{String(index + 1).padStart(2, '0')}
										</span>
										{#if block.type === 'photo'}<span class="badge badge--quiet">Foto</span>
										{:else if block.type === 'editor'}<span class="badge badge--draft"
												>Catatan internal · Tidak ditayangkan</span
											>
										{:else if kind === 'article'}
											<select
												class="field-input mt-0 min-h-9 w-auto py-1 text-xs"
												bind:value={block.type}
											>
												<option value="section">Bagian artikel</option>
												<option value="quote">Kutipan</option>
												<option value="source">Sumber</option>
											</select>
										{:else}
											<span class="badge badge--quiet">{itemLabel}</span>
										{/if}
									</div>

									<div class="flex items-center gap-1">
										<button
											type="button"
											class="flex h-9 w-9 items-center justify-center rounded-full border border-line/15 text-heading transition-colors hover:border-gold-dark hover:text-gold-dark disabled:cursor-not-allowed disabled:opacity-35"
											disabled={index === 0}
											onclick={() => moveBlock(index, -1)}
											aria-label="Naikkan bagian"
											title="Naikkan bagian"
										>
											<Icon name="chevron-up" class="h-4 w-4" />
										</button>
										<button
											type="button"
											class="flex h-9 w-9 items-center justify-center rounded-full border border-line/15 text-heading transition-colors hover:border-gold-dark hover:text-gold-dark disabled:cursor-not-allowed disabled:opacity-35"
											disabled={index === form.blocks.length - 1}
											onclick={() => moveBlock(index, 1)}
											aria-label="Turunkan bagian"
											title="Turunkan bagian"
										>
											<Icon name="chevron-down" class="h-4 w-4" />
										</button>
										<button
											type="button"
											class="flex h-9 w-9 items-center justify-center rounded-full border border-danger/25 text-danger transition-colors hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-35"
											onclick={() => removeBlock(index)}
											aria-label="Hapus bagian"
											title="Hapus bagian"
										>
											<Icon name="trash" class="h-4 w-4" />
										</button>
									</div>
								</div>

								{#if block.type === 'photo' && block.id}
									<img
										class="mt-4 max-h-72 w-full object-contain"
										src={resolve('/article-photo/[id]', { id: block.id })}
										alt={block.headingId}
										loading="lazy"
									/>
								{/if}
								<div class="mt-4 grid gap-6 lg:grid-cols-2">
									<div>
										<h3 class="meta text-gold-dark">Bahasa Indonesia</h3>
										<div class="mt-3 flex flex-col gap-4">
											<VisitField
												name={`heading-${block.key}-id`}
												label={`${headingLabel(block.type)} (ID)`}
												bind:value={block.headingId}
											/>
											<VisitField
												name={`body-${block.key}-id`}
												label={`${bodyLabel(block.type)} (ID)`}
												bind:value={block.bodyId}
												multiline
												rows={5}
												hint={typeHint(block.type)}
											/>
										</div>
									</div>

									<div
										class="border-t border-charcoal/10 pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6"
									>
										<h3 class="meta text-gold-dark">English</h3>
										<div class="mt-3 flex flex-col gap-4">
											<VisitField
												name={`heading-${block.key}-en`}
												label={`${headingLabel(block.type)} (EN)`}
												bind:value={block.headingEn}
											/>
											<VisitField
												name={`body-${block.key}-en`}
												label={`${bodyLabel(block.type)} (EN)`}
												bind:value={block.bodyEn}
												multiline
												rows={5}
												hint="If empty, the Indonesian version is used."
											/>
										</div>
									</div>
								</div>
							</article>
						{/each}
					</div>

					<button type="button" class="btn btn--outline btn--sm mt-4" onclick={addBlock}>
						<Icon name="plus" class="h-3.5 w-3.5" />
						{addLabel}
					</button>
				{/if}
			</section>
		</details>{/if}
	<div class="flex flex-wrap items-center gap-4">
		<button type="submit" class="btn btn--primary">
			{revision ? (form.status === 'draft' ? 'Simpan draf' : 'Tayangkan revisi') : 'Simpan halaman'}
			<Icon name="check" class="h-4 w-4" />
		</button>
	</div>
</form>
