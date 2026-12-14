<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import {
		sitePageFormSchema,
		type SitePageFormValues,
		type SitePageBlockFormValues
	} from '#lib/schemas/site-page.ts';
	import type { SitePageAdmin, SitePageBlockType } from '#lib/types/site-page.ts';
	import type { GalleryItemAdmin } from '#lib/types/gallery.ts';
	import { UPLOAD_LIMITS } from '#lib/upload/limits.ts';
	import Icon from '#lib/components/ui/Icon.svelte';
	import type { IconName } from '#lib/components/ui/icons.ts';
	import VisitField from './VisitField.svelte';
	import ArticleGallery from './ArticleGallery.svelte';

	let {
		page,
		values,
		gallery,
		label
	}: {
		page: SitePageAdmin;
		values: SitePageFormValues;
		gallery: GalleryItemAdmin[];
		label: string;
	} = $props();
	type Part = SitePageBlockFormValues & { key: string; file?: File; url?: string };
	type Draft = Omit<SitePageFormValues, 'blocks'> & { blocks: Part[] };
	const names: Record<SitePageBlockType, string> = {
		section: 'Teks artikel',
		paragraph: 'Lanjutan teks',
		photo: 'Gambar',
		source: 'Sumber',
		quote: 'Kutipan',
		editor: 'Catatan internal'
	};
	const icons: Record<SitePageBlockType, IconName> = {
		section: 'file',
		paragraph: 'file',
		photo: 'image',
		source: 'external',
		quote: 'layers',
		editor: 'info'
	};
	const kinds: SitePageBlockType[] = ['section', 'photo', 'quote', 'source'];
	function draft(input: SitePageFormValues): Draft {
		return { ...input, blocks: input.blocks.map((b, i) => ({ ...b, key: b.id ?? String(i) })) };
	}
	let form = $state(untrack(() => draft(values)));
	let version = $state(untrack(() => page.updatedAt));
	let revision = $state(untrack(() => page.hasPublishedVersion));
	let savedStatus = $state(untrack(() => page.status));
	let selected = $state(0);
	let current = $derived(form.blocks[selected]);
	let metadata = $state(false);
	let english = $state(false);
	let inserting = $state(false);
	let photoOnly = $state(false);
	let showList = $state(false);
	let removing = $state(false);
	let saving = $state(false);
	let message = $state('');
	let problem = $state('');
	let query = $state('');
	let position = $state(0);
	let list: HTMLDivElement;
	let preview: HTMLDialogElement;
	let picker: ArticleGallery;
	let publish: HTMLDialogElement;
	let panel: HTMLDivElement;
	let fileInput = $state<HTMLInputElement>();
	const paragraphs = (text: string) =>
		text
			.trim()
			.split(/\n\s*\n/)
			.filter(Boolean);
	const paragraphsId = $derived(current ? paragraphs(current.bodyId) : []);
	const canSplit = $derived(
		current && ['section', 'paragraph'].includes(current.type) && paragraphsId.length > 1
	);
	const title = (part: Part) =>
		part.headingId.trim() || part.bodyId.trim().split('\n')[0].slice(0, 80) || names[part.type];
	const matches = $derived(
		form.blocks
			.map((part, index) => ({ part, index }))
			.filter(({ part }) =>
				[part.headingId, part.bodyId, names[part.type]]
					.join(' ')
					.toLowerCase()
					.includes(query.trim().toLowerCase())
			)
	);
	function photo(part: Part): string {
		return (
			part.url ??
			gallery.find((item) => item.id === part.galleryId)?.imagePath ??
			(part.id
				? resolve('/article-photo/[id]', { id: part.id }) + '?v=' + encodeURIComponent(version)
				: '')
		);
	}
	function release(part: Part): void {
		if (part.url) URL.revokeObjectURL(part.url);
		part.url = undefined;
		part.file = undefined;
		part.upload = undefined;
	}
	onDestroy(() => form.blocks.forEach(release));
	function pick(index: number): void {
		selected = index;
		showList = false;
		inserting = false;
		photoOnly = false;
		removing = false;
		metadata = false;
		message = '';
		problem = '';
		english = false;
		void tick().then(() => {
			list?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
		});
	}
	function make(type: SitePageBlockType): Part {
		return {
			type,
			key: crypto.randomUUID(),
			id: null,
			headingId: '',
			bodyId: '',
			headingEn: '',
			bodyEn: ''
		};
	}
	function add(type: SitePageBlockType): void {
		const index = Math.min(selected + 1, form.blocks.length);
		const additions = [make(type)];
		if (type === 'photo' && canSplit && position > 0 && position < paragraphsId.length) {
			const next = make('paragraph');
			const en = paragraphs(current.bodyEn);
			if (en.length && en.length !== paragraphsId.length) {
				problem = 'Samakan jumlah paragraf Indonesia dan Inggris sebelum memisahkan teks.';
				return;
			}
			next.bodyId = paragraphsId.slice(position).join('\n\n');
			next.bodyEn = en.slice(position).join('\n\n');
			current.bodyId = paragraphsId.slice(0, position).join('\n\n');
			current.bodyEn = en.slice(0, position).join('\n\n');
			additions.push(next);
		}
		form.blocks.splice(index, 0, ...additions);
		query = '';
		pick(index);
		void tick().then(() => panel?.scrollIntoView({ block: 'nearest' }));
	}
	function move(to: number): void {
		if (to < 0 || to >= form.blocks.length) return;
		const [part] = form.blocks.splice(selected, 1);
		form.blocks.splice(to, 0, part);
		query = '';
		pick(to);
	}
	function remove(): void {
		release(current);
		form.blocks.splice(selected, 1);
		pick(Math.max(0, Math.min(selected, form.blocks.length - 1)));
	}
	function selectFile(file?: File): void {
		if (!file) return;
		if (
			!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
			!file.size ||
			file.size > UPLOAD_LIMITS.gallery
		) {
			problem = 'Gunakan JPG, PNG, atau WebP hingga 10 MB.';
			return;
		}
		release(current);
		current.url = URL.createObjectURL(file);
		current.file = file;
		current.upload = true;
		current.galleryId = undefined;
		problem = '';
		message = '';
	}
	function selectGallery(item: GalleryItemAdmin): void {
		release(current);
		current.galleryId = item.id;
		if (!current.headingId) current.headingId = item.translations.id.title;
		if (!current.bodyId) current.bodyId = item.translations.id.caption;
		problem = '';
		message = '';
	}
	function payload(): SitePageFormValues {
		return {
			...form,
			blocks: form.blocks.map(
				({ id, type, headingId, headingEn, bodyId, bodyEn, upload, galleryId }) => ({
					id,
					type,
					headingId,
					headingEn,
					bodyId,
					bodyEn,
					upload,
					galleryId
				})
			)
		};
	}
	let baseline = $state(untrack(() => JSON.stringify(payload())));
	const dirty = $derived(
		baseline !== JSON.stringify(payload()) || form.blocks.some((b) => !!b.file)
	);
	function validate(): boolean {
		const result = sitePageFormSchema.safeParse(payload());
		if (result.success) return true;
		const issue = result.error.issues[0];
		const index = issue.path[1];
		if (typeof index === 'number') {
			pick(index);
			const b = form.blocks[index];
			problem =
				'Bagian ' +
				(index + 1) +
				' · ' +
				(b.type === 'photo'
					? 'Pilih gambar, lalu isi deskripsi dan keterangan foto.'
					: issue.message);
		} else {
			metadata = true;
			showList = false;
			problem = issue.message;
		}
		return false;
	}
	type Success = { values: SitePageFormValues; updatedAt: string };
	type Failure = { errors: Record<string, string> };
	const submit: SubmitFunction<Success, Failure> = ({ formData, cancel }) => {
		if (saving || !validate()) return cancel();
		const data = payload();
		formData.delete('file');
		form.blocks.forEach((part, i) => {
			if (part.file) formData.set('photo-' + i, part.file);
		});
		for (const [key, value] of Object.entries(data))
			formData.set(key, typeof value === 'string' ? value : JSON.stringify(value));
		formData.set('pageId', page.id);
		formData.set('version', version);
		saving = true;
		problem = '';
		message = '';
		return ({ result }) => {
			saving = false;
			if (result.type === 'success' && result.data) {
				form.blocks.forEach(release);
				form = draft(result.data.values);
				version = result.data.updatedAt;
				baseline = JSON.stringify(payload());
				savedStatus = form.status;
				if (savedStatus === 'published') revision = false;
				message = savedStatus === 'draft' ? 'Draf disimpan.' : 'Artikel sudah tayang.';
			} else if (result.type === 'failure') {
				problem = Object.values(result.data?.errors ?? {})[0] || 'Periksa kembali isian artikel.';
			} else {
				problem = 'Gagal menyimpan. Periksa koneksi dan sesi login Anda.';
			}
		};
	};
</script>

<form
	action="?/save"
	method="POST"
	enctype="multipart/form-data"
	use:enhance={submit}
	onsubmit={(event) => {
		if (!event.submitter) event.preventDefault();
	}}
>
	<fieldset disabled={saving} class="min-w-0">
		<div class="flex flex-wrap items-center justify-between gap-4">
			<div>
				<div class="flex items-center gap-2 text-sm text-muted">
					<a class="underline" href={resolve('admin/pages')}>Halaman</a> / {label}
					<span class="badge {savedStatus === 'draft' ? 'badge--draft' : 'badge--published'}"
						>{savedStatus === 'draft' ? 'Draf' : 'Tayang'}</span
					>
				</div>
				<h1 class="title-sm mt-2 text-heading">{form.titleId || label}</h1>
			</div>
			<div class="flex flex-wrap items-center gap-2">
				<button type="button" class="btn btn--outline btn--sm" onclick={() => preview.showModal()}
					><Icon name="eye" />Pratinjau</button
				>
				<button
					type="submit"
					class="btn btn--primary btn--sm"
					onclick={() => (form.status = savedStatus)}
					><Icon name="check" />{saving
						? 'Menyimpan…'
						: savedStatus === 'draft'
							? 'Simpan draf'
							: 'Simpan perubahan'}</button
				>
				<button
					type="button"
					class="px-2 py-2 text-sm font-semibold text-muted underline underline-offset-4"
					onclick={() => publish.showModal()}
					>{savedStatus === 'draft' ? 'Tayangkan…' : 'Jadikan draf…'}</button
				>
			</div>
		</div>
		<div aria-live="polite" class="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-muted">
			{dirty ? 'Perubahan belum disimpan. ' : message}
			{revision ? 'Artikel lama tetap tayang selama draf ini disunting.' : ''}
			{#if page.slug === 'sejarah'}<a
					href={resolve('admin/pages/sejarah/preview')}
					target="_blank"
					rel="noopener"
					class="underline underline-offset-4">Lihat versi tersimpan</a
				>{/if}
		</div>
		{#if problem}<p class="alert alert--error mt-3" role="alert">{problem}</p>{/if}
		<div class="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(14rem,30%)_minmax(0,1fr)]">
			<aside class="surface min-w-0 p-3">
				<button
					type="button"
					class="flex w-full items-center justify-between gap-3 p-1 text-sm font-semibold text-heading lg:hidden"
					aria-expanded={showList}
					onclick={() => (showList = !showList)}
					><Icon name="layers" /><span class="min-w-0 flex-1 truncate text-left"
						>{showList
							? 'Tutup daftar bagian'
							: metadata
								? 'Judul dan ringkasan'
								: current
									? selected + 1 + ' / ' + form.blocks.length + ' · ' + title(current)
									: 'Daftar bagian'}</span
					><Icon name={showList ? 'chevron-up' : 'chevron-down'} /></button
				>
				<div class={showList ? '' : 'hidden lg:block'}>
					<div class="flex items-center justify-between px-2 py-1">
						<h2 class="font-semibold text-heading">Artikel</h2>
						<span class="text-xs text-muted">{form.blocks.length} bagian</span>
					</div>
					<button
						type="button"
						class="mt-2 flex w-full items-center gap-2 rounded-md p-2 text-left text-sm text-heading hover:bg-gold/10 aria-current:bg-gold/15"
						aria-current={metadata}
						onclick={() => {
							metadata = true;
							showList = false;
							inserting = false;
							english = false;
							problem = '';
						}}><Icon name="settings" class="h-4 w-4" />Judul dan ringkasan</button
					>
					<input
						type="search"
						class="field-input my-2"
						aria-label="Cari bagian"
						placeholder="Cari bagian…"
						bind:value={query}
					/>
					<div bind:this={list} class="max-h-40 overflow-y-auto overscroll-contain lg:max-h-[52vh]">
						{#each matches as { part, index } (part.key)}
							<button
								type="button"
								aria-current={!metadata && index === selected}
								class="flex w-full items-center gap-2 rounded-md border-l-2 border-transparent px-2 py-2.5 text-left text-sm text-body hover:bg-gold/10 aria-current:border-gold-dark aria-current:bg-gold/15 aria-current:font-semibold aria-current:text-heading"
								onclick={() => pick(index)}
							>
								<span class="w-5 shrink-0 text-xs text-muted tabular-nums"
									>{String(index + 1).padStart(2, '0')}</span
								>
								{#if part.type === 'photo' && photo(part)}<img
										src={photo(part)}
										alt=""
										class="h-8 w-10 shrink-0 rounded-xs object-cover"
										loading="lazy"
									/>{:else}<Icon
										name={icons[part.type]}
										class="h-4 w-4 shrink-0 text-gold-dark"
									/>{/if}
								<span class="truncate">{title(part)}</span>
							</button>
						{:else}<p class="p-2 text-sm text-muted">
								{query ? 'Bagian tidak ditemukan.' : 'Belum ada bagian.'}
							</p>{/each}
					</div>
				</div>
			</aside>

			<div bind:this={panel} class="surface min-w-0 scroll-mt-36 p-4 sm:p-6">
				<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line/15 pb-4">
					<h2 class="flex items-center gap-2 font-semibold text-heading">
						<Icon
							name={metadata ? 'settings' : current ? icons[current.type] : 'file'}
							class="h-5 w-5 text-gold-dark"
						/>{metadata ? 'Judul dan ringkasan' : current ? names[current.type] : 'Mulai menulis'}
					</h2>
					{#if !metadata && current}
						<div class="flex items-center gap-1">
							<label class="flex items-center gap-1 text-xs text-muted"
								>Urutan<select
									class="w-[4.4rem] rounded border border-line/25 bg-paper p-2 text-heading"
									value={selected}
									onchange={(e) => move(Number(e.currentTarget.value))}
									>{#each form.blocks as part, i (part.key)}<option value={i}>{i + 1}</option
										>{/each}</select
								></label
							>
							<button
								type="button"
								class="p-2 text-heading disabled:opacity-30"
								disabled={selected === 0}
								aria-label="Naikkan bagian"
								onclick={() => move(selected - 1)}><Icon name="chevron-up" /></button
							>
							<button
								type="button"
								class="p-2 text-heading disabled:opacity-30"
								disabled={selected === form.blocks.length - 1}
								aria-label="Turunkan bagian"
								onclick={() => move(selected + 1)}><Icon name="chevron-down" /></button
							>
							<button
								type="button"
								class="p-2 text-danger"
								aria-label="Hapus bagian"
								onclick={() => (removing = true)}><Icon name="trash" /></button
							>
						</div>{/if}
				</div>
				{#if metadata}
					<div class="mt-4 grid gap-4">
						<VisitField name="titleId" label="Judul halaman" bind:value={form.titleId} />
						<VisitField
							name="descriptionId"
							label="Ringkasan pembuka"
							multiline
							bind:value={form.descriptionId}
						/>
						<VisitField name="eyebrowId" label="Label di atas judul" bind:value={form.eyebrowId} />
						<VisitField
							name="verificationNoteId"
							label="Catatan untuk pengunjung"
							bind:value={form.verificationNoteId}
						/>
						<details>
							<summary class="cursor-pointer text-sm font-medium text-heading"
								>Terjemahan Inggris</summary
							>
							<div class="mt-4 grid gap-4">
								<VisitField name="titleEn" label="Title" bind:value={form.titleEn} /><VisitField
									name="descriptionEn"
									label="Summary"
									multiline
									bind:value={form.descriptionEn}
								/><VisitField
									name="eyebrowEn"
									label="Label"
									bind:value={form.eyebrowEn}
								/><VisitField
									name="verificationNoteEn"
									label="Note"
									bind:value={form.verificationNoteEn}
								/>
							</div>
						</details>
						<button
							class="btn btn--outline btn--sm justify-self-start"
							type="button"
							onclick={() => pick(selected)}>Kembali ke isi artikel</button
						>
					</div>
				{:else}
					{#if current}
						{#if removing}<div class="alert alert--warning mt-3">
								Hapus bagian ini dari artikel?
								<button type="button" class="ml-2 underline" onclick={() => (removing = false)}
									>Batal</button
								>
								<button
									type="button"
									class="ml-3 font-semibold text-danger underline"
									onclick={remove}>Ya, hapus</button
								>
							</div>{/if}
						{#key current.key}
							<div class="mt-4 grid min-w-0 gap-4">
								{#if current.type === 'editor'}<p class="text-sm text-muted">
										Hanya dapat dibaca oleh pengelola.
									</p>{/if}
								{#if current.type === 'photo'}
									<div
										class="rounded-md border border-dashed border-line/25 bg-sand p-4 text-center"
									>
										{#if photo(current)}<img
												src={photo(current)}
												alt={current.headingId || 'Pratinjau gambar'}
												class="mx-auto mb-4 max-h-64 max-w-full rounded object-contain"
											/>{:else}<Icon
												name="image"
												class="mx-auto mb-3 h-10 w-10 text-gold-dark"
											/>{/if}
										<input
											type="file"
											accept="image/jpeg,image/png,image/webp"
											bind:this={fileInput}
											aria-label="Berkas gambar"
											class="hidden"
											onchange={(e) => {
												selectFile(e.currentTarget.files?.[0]);
												e.currentTarget.value = '';
											}}
										/>
										<div class="flex flex-wrap justify-center gap-2">
											<button
												type="button"
												class="btn btn--primary btn--sm"
												onclick={() => fileInput?.click()}
												><Icon name="upload" />{photo(current)
													? 'Ganti gambar'
													: 'Unggah gambar'}</button
											>
											<button
												type="button"
												class="btn btn--outline btn--sm"
												onclick={() => picker.open()}><Icon name="grid" />Pilih dari galeri</button
											>
										</div>
										<p class="mt-2 text-xs text-muted">JPG, PNG, atau WebP hingga 10 MB</p>
									</div>
								{/if}
								{#if current.type !== 'paragraph'}
									<VisitField
										name="headingId"
										label={current.type === 'photo'
											? 'Deskripsi visual foto'
											: current.type === 'section'
												? 'Subjudul (ID)'
												: current.type === 'quote'
													? 'Nama narasumber (opsional)'
													: 'Judul'}
										placeholder={current.type === 'photo'
											? 'Contoh: Arca lembu di sisi gapura'
											: ''}
										bind:value={current.headingId}
									/>
								{/if}
								<VisitField
									name="bodyId"
									label={current.type === 'photo'
										? 'Keterangan dan kredit foto'
										: current.type === 'source'
											? 'Referensi dan tautan'
											: current.type === 'quote'
												? 'Isi kutipan'
												: 'Isi tulisan'}
									multiline
									rows={current.type === 'photo' ? 3 : 8}
									bind:value={current.bodyId}
									hint={current.type === 'source'
										? 'Letakkan setiap tautan HTTPS di baris tersendiri.'
										: current.type === 'section' || current.type === 'paragraph'
											? 'Pisahkan paragraf dengan satu baris kosong.'
											: ''}
								/>
								{#if current.type !== 'editor'}
									<details bind:open={english}>
										<summary class="cursor-pointer text-sm font-medium text-heading"
											>Terjemahan Inggris (opsional)</summary
										>
										<div class="mt-3 grid gap-3">
											{#if current.type !== 'paragraph'}<VisitField
													name="headingEn"
													label={current.type === 'photo' ? 'Alt text' : 'Title'}
													bind:value={current.headingEn}
												/>{/if}
											<VisitField
												name="bodyEn"
												label={current.type === 'photo' ? 'Caption and credit' : 'Text'}
												multiline
												rows={5}
												bind:value={current.bodyEn}
											/>
										</div>
									</details>{/if}
							</div>{/key}
					{/if}
					<div class="mt-5 border-t border-line/15 pt-4">
						<div class="flex flex-wrap gap-2">
							<button
								type="button"
								class="btn btn--outline btn--sm"
								aria-expanded={inserting}
								onclick={() => {
									inserting = photoOnly || !inserting;
									photoOnly = false;
									position = 0;
								}}><Icon name="plus" />Tambah bagian</button
							>
							{#if current && ['section', 'paragraph'].includes(current.type)}
								<button
									type="button"
									class="btn btn--outline btn--sm"
									onclick={() => {
										position = 0;
										if (canSplit) {
											inserting = true;
											photoOnly = true;
											position = 1;
										} else add('photo');
									}}><Icon name="image" />Sisipkan gambar</button
								>
							{/if}
						</div>
						{#if inserting}
							<div class="mt-4 rounded-md bg-sand p-4">
								<p class="mb-3 text-sm text-heading">
									{photoOnly
										? 'Sisipkan gambar di bagian ini'
										: current
											? 'Tambahkan setelah bagian ' + (selected + 1)
											: 'Pilih jenis bagian pertama'}
								</p>
								{#if canSplit && photoOnly}
									<label class="field-label"
										>Letak gambar<select class="field-input mb-3" bind:value={position}>
											<option value={0}>Di akhir bagian</option>
											{#each paragraphsId.slice(0, -1) as paragraph, i (i)}<option value={i + 1}
													>Setelah paragraf {i + 1} · {paragraph.slice(0, 26)}…</option
												>{/each}
										</select></label
									>
								{/if}
								<div class="flex flex-wrap gap-2">
									{#if photoOnly}
										<button
											class="btn btn--primary btn--sm"
											type="button"
											onclick={() => add('photo')}>Lanjutkan</button
										>
										<button
											class="btn btn--outline btn--sm"
											type="button"
											onclick={() => {
												inserting = false;
												photoOnly = false;
											}}>Batal</button
										>
									{:else}
										{#each kinds as kind (kind)}
											<button
												type="button"
												class="btn btn--outline btn--sm"
												onclick={() => add(kind)}><Icon name={icons[kind]} />{names[kind]}</button
											>
										{/each}{/if}
								</div>
							</div>{/if}
					</div>
				{/if}
			</div>
		</div>
	</fieldset>
	<dialog
		bind:this={publish}
		class="m-auto w-[min(92vw,28rem)] rounded-lg bg-paper p-6 text-heading backdrop:bg-black/60"
	>
		<h2 class="title-sm">
			{savedStatus === 'draft' ? 'Tayangkan artikel?' : 'Tarik artikel dari situs?'}
		</h2>
		<p class="my-4 text-sm text-body">
			{savedStatus === 'draft'
				? 'Pengunjung akan melihat naskah dan semua gambar yang dipilih. Pastikan isi dan izin foto sudah diperiksa.'
				: 'Artikel ini tidak akan ditampilkan kepada pengunjung.'}
		</p>
		<div class="flex flex-wrap justify-end gap-2">
			<button type="button" class="btn btn--outline btn--sm" onclick={() => publish.close()}
				>Batal</button
			><button
				type="submit"
				class="btn btn--primary btn--sm"
				onclick={() => {
					form.status = savedStatus === 'draft' ? 'published' : 'draft';
					publish.close();
				}}>{savedStatus === 'draft' ? 'Tayangkan artikel' : 'Jadikan draf'}</button
			>
		</div>
	</dialog>
</form>
<ArticleGallery bind:this={picker} {gallery} onchoose={selectGallery} />
<dialog
	bind:this={preview}
	class="m-auto max-h-[90dvh] w-[min(94vw,48rem)] overflow-auto rounded-lg bg-paper text-body backdrop:bg-black/60"
>
	<div
		class="sticky top-0 flex items-center justify-between border-b border-line/15 bg-paper px-5 py-3"
	>
		<strong class="text-heading">Pratinjau · Indonesia</strong><button
			class="btn btn--outline btn--sm"
			type="button"
			onclick={() => preview.close()}>Tutup</button
		>
	</div>
	<article class="grid gap-5 p-5 sm:p-9">
		<header>
			<p class="eyebrow">{form.eyebrowId}</p>
			<h2 class="title-sm my-3 text-heading">{form.titleId}</h2>
			<p>{form.descriptionId}</p>
			{#if form.verificationNoteId}<p class="mt-2 text-sm">{form.verificationNoteId}</p>{/if}
		</header>
		{#each form.blocks as b (b.key)}
			{#if b.type === 'photo'}
				<figure>
					{#if photo(b)}<img
							class="mx-auto max-h-96 object-contain"
							src={photo(b)}
							alt={b.headingId}
						/>{/if}
					<figcaption class="mt-2 text-sm">{b.bodyId}</figcaption>
				</figure>
			{:else if b.type !== 'editor'}
				<section class="wrap-anywhere">
					{#if b.headingId}<h3 class="mb-2 font-display text-xl text-heading">
							{b.headingId}
						</h3>{/if}
					<p class="leading-relaxed whitespace-pre-line">{b.bodyId}</p>
				</section>
			{/if}
		{/each}
	</article>
</dialog>
