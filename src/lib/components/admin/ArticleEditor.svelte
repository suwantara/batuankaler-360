<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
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
	import RichTextField from './RichTextField.svelte';
	import ArticleText from '#lib/components/public/ArticleText.svelte';
	import { articleBlocks, articleText, blockText, encodeBlocks } from '#lib/article-text.ts';
	import ArticleGallery from './ArticleGallery.svelte';
	import ConfirmDialog from './ConfirmDialog.svelte';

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
	// -1 closes all sections and -2 opens the page introduction.
	let selected = $state(-1);
	let current = $derived(form.blocks[selected]);
	const metadata = $derived(selected === -2);
	let english = $state(false);
	let chooser: HTMLDialogElement;
	let insertAt = $state(0);
	let photoOnly = $state(false);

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
	let panel = $state<HTMLDivElement>();
	let fileInput = $state<HTMLInputElement>();
	let liveAnnouncement = $state('');
	type DragState = {
		from: number;
		startX: number;
		startY: number;
		clientY: number;
		offsetY: number;
		left: number;
		width: number;
		active: boolean;
		slot: number;
	};
	let drag = $state<DragState | null>(null);
	let suppressClick = false;
	let resetClickTimer: ReturnType<typeof setTimeout> | undefined;
	const rich = $derived(current && (current.type === 'section' || current.type === 'paragraph'));
	const paragraphsId = $derived(rich ? articleBlocks(current.bodyId) : []);
	const canSplit = $derived(
		current && ['section', 'paragraph'].includes(current.type) && paragraphsId.length > 1
	);
	const title = (part: Part) =>
		part.headingId.trim() ||
		articleText(part.bodyId).trim().split('\n')[0].slice(0, 80) ||
		names[part.type];
	const matches = $derived(
		form.blocks
			.map((part, index) => ({ part, index }))
			.filter(({ part }) =>
				[part.headingId, articleText(part.bodyId), names[part.type]]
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
	onDestroy(() => {
		form.blocks.forEach(release);
		stopDrag();
		if (resetClickTimer) clearTimeout(resetClickTimer);
	});
	function pick(index: number): void {
		selected = index;

		query = '';
		photoOnly = false;
		removing = false;
		message = '';
		problem = '';
		english = false;
		void tick().then(() => {
			panel?.focus({ preventScroll: true });
			panel?.scrollIntoView({ block: 'start' });
		});
	}
	function closeSection(): void {
		const last = selected;
		selected = -1;

		photoOnly = false;
		removing = false;
		void tick().then(() =>
			list?.querySelector<HTMLButtonElement>('[data-part="' + last + '"]')?.focus()
		);
	}
	function choose(at: number): void {
		insertAt = at;
		position = 0;
		photoOnly = false;
		chooser.showModal();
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
		const index = photoOnly ? selected + 1 : insertAt;
		chooser.close();
		const additions = [make(type)];
		if (type === 'photo' && canSplit && position > 0 && position < paragraphsId.length) {
			const next = make('paragraph');
			const en = articleBlocks(current.bodyEn);
			if (en.length && en.length !== paragraphsId.length) {
				problem = 'Samakan jumlah paragraf Indonesia dan Inggris sebelum memisahkan teks.';
				return;
			}
			next.bodyId = encodeBlocks(paragraphsId.slice(position));
			next.bodyEn = encodeBlocks(en.slice(position));
			current.bodyId = encodeBlocks(paragraphsId.slice(0, position));
			current.bodyEn = encodeBlocks(en.slice(0, position));
			additions.push(next);
		}
		form.blocks.splice(index, 0, ...additions);
		query = '';
		pick(index);
	}
	function reorder(from: number, to: number): void {
		if (
			from === to ||
			from < 0 ||
			to < 0 ||
			from >= form.blocks.length ||
			to >= form.blocks.length
		) {
			return;
		}
		const [part] = form.blocks.splice(from, 1);
		form.blocks.splice(to, 0, part);
		if (selected === from) {
			selected = to;
		} else if (from < selected && to >= selected) {
			selected -= 1;
		} else if (from > selected && to <= selected) {
			selected += 1;
		}
		message = '';
		problem = '';
		liveAnnouncement = `${title(part)} dipindahkan ke urutan ${to + 1} dari ${form.blocks.length}.`;
	}
	function computeSlot(clientY: number): number {
		if (!list) return 0;
		const rows = Array.from(list.querySelectorAll<HTMLElement>('[data-block-index]'));
		for (const row of rows) {
			const idx = Number(row.dataset.blockIndex);
			const rect = row.getBoundingClientRect();
			if (clientY < rect.top + rect.height / 2) return idx;
		}
		return form.blocks.length;
	}
	function onWindowPointerMove(event: PointerEvent): void {
		if (!drag) return;
		if (!drag.active) {
			if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) <= 6) return;
			drag.active = true;
			suppressClick = true;
			window.getSelection()?.removeAllRanges();
			document.body.style.cursor = 'grabbing';
		}
		drag.clientY = event.clientY;
		drag.slot = computeSlot(event.clientY);
		if (event.clientY < 96) {
			window.scrollBy({ top: -16 });
		} else if (event.clientY > window.innerHeight - 72) {
			window.scrollBy({ top: 16 });
		}
	}
	function stopDrag(): void {
		if (typeof window !== 'undefined') {
			window.removeEventListener('pointermove', onWindowPointerMove);
			window.removeEventListener('pointerup', onWindowPointerUp);
			window.removeEventListener('pointercancel', onWindowPointerCancel);
			document.body.style.cursor = '';
		}
		drag = null;
	}
	function onWindowPointerUp(): void {
		const active = drag?.active ? drag : null;
		stopDrag();
		if (active) {
			const to = active.slot > active.from ? active.slot - 1 : active.slot;
			reorder(active.from, to);
			if (resetClickTimer) clearTimeout(resetClickTimer);
			resetClickTimer = setTimeout(() => {
				suppressClick = false;
			}, 0);
		}
	}
	function onWindowPointerCancel(): void {
		stopDrag();
		suppressClick = false;
	}
	function startDrag(event: PointerEvent, index: number, immediate: boolean): void {
		if (saving || query.trim() || form.blocks.length < 2 || event.button !== 0) return;
		if (!immediate && event.pointerType !== 'mouse') return;
		const row = (event.currentTarget as HTMLElement).closest<HTMLElement>('[data-block-index]');
		if (!row) return;
		if (immediate) {
			event.preventDefault();
			event.stopPropagation();
			(event.currentTarget as HTMLElement).blur();
			suppressClick = true;
			document.body.style.cursor = 'grabbing';
		}
		const rect = row.getBoundingClientRect();
		drag = {
			from: index,
			startX: event.clientX,
			startY: event.clientY,
			clientY: event.clientY,
			offsetY: event.clientY - rect.top,
			left: rect.left,
			width: rect.width,
			active: immediate,
			slot: index
		};
		window.addEventListener('pointermove', onWindowPointerMove);
		window.addEventListener('pointerup', onWindowPointerUp);
		window.addEventListener('pointercancel', onWindowPointerCancel);
	}
	function handleGripKeydown(event: KeyboardEvent, index: number): void {
		if (saving || query.trim() || form.blocks.length < 2) return;
		let target = -1;
		if (event.key === 'ArrowUp') target = index - 1;
		else if (event.key === 'ArrowDown') target = index + 1;
		else if (event.key === 'Home') target = 0;
		else if (event.key === 'End') target = form.blocks.length - 1;
		if (target < 0 || target >= form.blocks.length || target === index) return;
		event.preventDefault();
		const key = form.blocks[index]?.key;
		reorder(index, target);
		void tick().then(() => {
			if (key) {
				list?.querySelector<HTMLButtonElement>(`[data-grip="${CSS.escape(key)}"]`)?.focus();
			}
		});
	}
	function remove(): void {
		release(current);
		form.blocks.splice(selected, 1);
		selected = Math.min(selected, form.blocks.length - 1);
		closeSection();
		problem = '';
		message = '';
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
	let leaveUrl = $state<URL | null>(null);
	let allowLeave = false;
	beforeNavigate((navigation) => {
		if (allowLeave || (!dirty && !saving)) return;
		navigation.cancel();
		if (navigation.type === 'leave') return;
		if (navigation.to?.url) {
			leaveUrl = navigation.to.url;
		}
	});
	function cancelLeave(): void {
		leaveUrl = null;
	}
	function confirmLeave(): void {
		const target = leaveUrl;
		leaveUrl = null;
		if (!target) return;
		allowLeave = true;
		window.location.assign(target.href);
	}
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
			pick(-2);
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
				message = savedStatus === 'draft' ? 'Draf disimpan.' : 'Perubahan sudah tayang.';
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
	<fieldset disabled={saving} class="w-full min-w-0">
		<legend class="sr-only">Sunting halaman {label}</legend>
		<a
			href={resolve('admin/pages')}
			class="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-heading underline underline-offset-4"
			><Icon name="arrow-left" class="size-4" />Semua halaman</a
		>
		{#if page.slug === 'sejarah'}<a
				href={resolve('admin/pages/sejarah/versions')}
				class="btn btn--outline btn--sm ml-4">Riwayat versi</a
			>{/if}
		<div class="mt-2 flex flex-wrap items-center gap-3">
			<h1 class="display-md text-heading">Ubah {label}</h1>
			<span class="badge {savedStatus === 'draft' ? 'badge--draft' : 'badge--published'}"
				>{savedStatus === 'draft' ? 'Draf' : 'Tayang'}</span
			>
		</div>
		<p class="mt-2 text-sm leading-relaxed text-body">
			{savedStatus === 'published'
				? 'Perubahan langsung terlihat di situs setelah disimpan.'
				: revision
					? 'Pengunjung masih melihat artikel lama. Untuk menerbitkan perubahan, buka Pratinjau.'
					: 'Draf hanya terlihat oleh pengelola. Untuk menerbitkan artikel, buka Pratinjau.'}
		</p>
		<div
			class="save-bar surface sticky top-[4.25rem] z-10 my-5 flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6"
		>
			<div aria-live="polite" class="min-w-0 flex-1 text-sm text-body max-sm:basis-full">
				{#if problem}<p class="text-danger" role="alert">
						{problem}
					</p>{:else if saving}Menyimpan…{:else if message && !dirty}<span
						class="inline-flex items-center gap-2 font-medium text-heading"
						><Icon name="check" class="size-4" />{message}</span
					>{:else if dirty}Perubahan belum disimpan{:else if current || metadata}Simpan setelah
					selesai mengubah isi.{:else}Pilih bagian yang ingin diubah.{/if}
			</div>
			<button
				type="button"
				class="btn btn--outline btn--sm max-sm:flex-1"
				onclick={() => preview.showModal()}><Icon name="eye" class="size-4" />Pratinjau</button
			>
			<button
				type="submit"
				class="btn btn--primary btn--sm max-sm:flex-1"
				onclick={() => (form.status = savedStatus)}
				><Icon name="check" class="size-4" />{savedStatus === 'draft'
					? 'Simpan draf'
					: 'Simpan perubahan'}</button
			>
		</div>
		<div bind:this={list} class="grid min-w-0 gap-5">
			<section class="surface min-w-0">
				{#if metadata}
					<div class="editing p-4 sm:p-6" bind:this={panel} tabindex="-1">
						<div class="flex items-center justify-between gap-3">
							<h2 class="title-sm text-heading">Judul dan pengantar</h2>
							<button type="button" class="action" onclick={closeSection}
								>Tutup <Icon name="chevron-up" class="size-4" /></button
							>
						</div>
						<div class="mt-4 grid gap-4">
							<VisitField name="titleId" label="Judul halaman" bind:value={form.titleId} />
							<VisitField
								name="descriptionId"
								label="Ringkasan pembuka"
								multiline
								bind:value={form.descriptionId}
							/>
							<VisitField
								name="eyebrowId"
								label="Label di atas judul"
								bind:value={form.eyebrowId}
							/>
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
						</div>
					</div>
				{:else}
					<button
						type="button"
						class="flex w-full items-start gap-3 p-4 text-left hover:bg-gold/10 sm:p-6"
						data-part="-2"
						aria-label="Ubah judul dan pengantar"
						onclick={() => pick(-2)}
					>
						<span class="min-w-0 flex-auto"
							><span class="mb-2 block text-xs font-semibold tracking-wide text-body uppercase"
								>Judul dan pengantar</span
							>
							<span class="block font-display text-2xl wrap-anywhere text-heading"
								>{form.titleId || 'Tambahkan judul halaman'}</span
							>
							<span class="mt-1 line-clamp-2 text-sm leading-relaxed wrap-anywhere text-body"
								>{form.descriptionId || 'Tulis pengantar singkat untuk pengunjung.'}</span
							></span
						>
						<span class="action">Ubah<Icon name="chevron-down" class="size-4" /></span></button
					>
				{/if}
			</section>
			<section class="min-w-0">
				<div class="mb-3 flex flex-wrap items-center justify-between gap-2">
					<h2 class="title-sm text-heading">Isi artikel</h2>
					<button
						class="btn btn--outline btn--sm"
						type="button"
						onclick={() => choose(form.blocks.length)}
						><Icon name="plus" class="size-4" />Tambah bagian</button
					>
				</div>
				{#if form.blocks.length > 4 || query}
					<label class="relative mb-3 block"
						><span class="sr-only">Cari bagian</span>
						<Icon
							name="search"
							class="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted"
						/>
						<input
							class="field-input mt-0 pl-11"
							type="search"
							placeholder="Cari judul, isi tulisan, atau foto…"
							bind:value={query}
							oninput={() => {
								selected = -1;

								photoOnly = false;
								removing = false;
							}}
						/>
					</label>{/if}
				<div class="surface divide-y divide-line/15 {drag?.active ? 'select-none' : ''}">
					<span class="sr-only" aria-live="polite">{liveAnnouncement}</span>
					{#each matches as { part, index } (part.key)}
						{@const canReorder = !query.trim() && form.blocks.length > 1}
						{@const showDropBefore =
							drag?.active &&
							drag.slot === index &&
							drag.slot !== drag.from &&
							drag.slot !== drag.from + 1}
						{@const showDropAfter =
							drag?.active &&
							index === form.blocks.length - 1 &&
							drag.slot === form.blocks.length &&
							drag.slot !== drag.from + 1}
						<div
							data-block-index={index}
							class="relative transition-opacity {drag?.active && drag.from === index
								? 'bg-sand/50 opacity-40'
								: ''}"
						>
							{#if showDropBefore}
								<div
									aria-hidden="true"
									class="pointer-events-none absolute inset-x-0 -top-0.5 z-20 flex items-center"
								>
									<span class="-ml-1 size-2.5 rounded-full bg-gold-dark"></span>
									<span class="h-[3px] flex-1 bg-gold-dark"></span>
								</div>
							{/if}
							{#if index === selected && current}
								<div class="editing min-w-0 p-4 sm:p-6" bind:this={panel} tabindex="-1">
									<div class="flex flex-wrap items-center justify-between gap-3">
										<h3 class="flex items-center gap-2 font-semibold text-heading">
											<Icon name={icons[current.type]} class="size-5" />{names[current.type]} · {index +
												1} dari {form.blocks.length}
										</h3>
										<button type="button" class="action" onclick={closeSection}
											>Tutup <Icon name="chevron-up" class="size-4" /></button
										>
									</div>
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
															onclick={() => picker.open()}
															><Icon name="grid" />Pilih dari galeri</button
														>
													</div>
													<p class="mt-2 text-xs text-muted">JPG, PNG, atau WebP hingga 10 MB</p>
												</div>
											{/if}
											{#if current.type !== 'paragraph'}
												<VisitField
													name="headingId"
													label={current.type === 'photo'
														? 'Apa yang terlihat pada foto?'
														: current.type === 'section'
															? 'Judul bagian'
															: current.type === 'quote'
																? 'Nama narasumber (opsional)'
																: 'Judul'}
													placeholder={current.type === 'photo'
														? 'Contoh: Arca lembu di sisi gapura'
														: ''}
													bind:value={current.headingId}
												/>
											{/if}
											{#if rich}<RichTextField
													label="Isi tulisan"
													disabled={saving}
													bind:value={current.bodyId}
												/>{:else}<VisitField
													name="bodyId"
													label={current.type === 'photo'
														? 'Keterangan dan sumber foto'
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
														: ''}
												/>{/if}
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
														{#if rich}<RichTextField
																label="Article text"
																disabled={saving}
																bind:value={current.bodyEn}
															/>{:else}<VisitField
																name="bodyEn"
																label={current.type === 'photo' ? 'Caption and credit' : 'Text'}
																multiline
																rows={5}
																bind:value={current.bodyEn}
															/>{/if}
													</div>
												</details>{/if}
										</div>{/key}
									<div class="mt-5 flex flex-wrap items-center gap-2 border-t border-line/15 pt-4">
										{#if rich}
											<button
												type="button"
												class="btn btn--outline btn--sm"
												onclick={() => {
													photoOnly = true;
													position = canSplit ? 1 : 0;
													if (!canSplit) add('photo');
												}}><Icon name="image" class="size-4" />Sisipkan gambar</button
											>
										{/if}
										<button
											type="button"
											class="btn btn--outline btn--sm"
											onclick={() => choose(selected + 1)}
											><Icon name="plus" class="size-4" />Tambah setelah ini</button
										>
										<button
											type="button"
											class="btn btn--danger btn--sm sm:ml-auto"
											onclick={() => (removing = true)}
											><Icon name="trash" class="size-4" />Hapus bagian</button
										>
									</div>
									{#if photoOnly && canSplit}
										<div class="mt-3 rounded-md bg-sand p-4">
											<label class="field-label"
												>Letak gambar<select class="field-input mb-3" bind:value={position}>
													<option value={0}>Di akhir bagian</option>
													{#each paragraphsId.slice(0, -1) as paragraph, i (i)}
														<option value={i + 1}
															>Setelah paragraf {i + 1} · {blockText(paragraph).slice(
																0,
																26
															)}…</option
														>
													{/each}
												</select></label
											>
											<button
												type="button"
												class="btn btn--primary btn--sm"
												onclick={() => add('photo')}>Lanjutkan</button
											>
											<button type="button" class="action ml-3" onclick={() => (photoOnly = false)}
												>Batal</button
											>
										</div>{/if}
									{#if removing}
										<div
											role="alert"
											class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded bg-sand p-3 text-sm text-body"
										>
											<span>Hapus bagian {selected + 1} dari artikel?</span>
											<span class="flex items-center gap-3">
												<button type="button" class="action" onclick={() => (removing = false)}
													>Batal</button
												>
												<button
													type="button"
													class="inline-flex min-h-11 items-center font-semibold text-danger underline"
													onclick={remove}>Ya, hapus</button
												>
											</span>
										</div>
									{/if}
								</div>
							{:else}
								<div class="flex items-stretch">
									{#if canReorder}
										<button
											type="button"
											data-grip={part.key}
											title="Geser untuk mengubah urutan"
											aria-label={'Ubah urutan bagian ' +
												(index + 1) +
												' · ' +
												title(part) +
												'. Tarik atau tekan panah atas dan bawah.'}
											class="flex w-11 shrink-0 cursor-grab touch-none items-center justify-center text-muted transition-colors hover:bg-gold/10 hover:text-heading active:cursor-grabbing sm:w-12"
											onpointerdown={(e) => startDrag(e, index, true)}
											onkeydown={(e) => handleGripKeydown(e, index)}
										>
											<Icon name="grip" class="size-5" />
										</button>
									{/if}
									<button
										type="button"
										data-part={index}
										aria-label={'Ubah bagian ' +
											(index + 1) +
											' · ' +
											names[part.type] +
											' · ' +
											title(part)}
										class="flex min-w-0 flex-1 items-center gap-3 py-4 pr-4 text-left hover:bg-gold/10 sm:gap-4 sm:py-5 sm:pr-6 {canReorder
											? 'pl-1'
											: 'pl-4 sm:pl-6'}"
										onpointerdown={(e) => startDrag(e, index, false)}
										onclick={() => {
											if (suppressClick) return;
											pick(index);
										}}
									>
										<span class="hidden w-5 shrink-0 text-sm text-muted tabular-nums sm:block"
											>{String(index + 1).padStart(2, '0')}</span
										>
										{#if part.type === 'photo' && photo(part)}
											<img
												src={photo(part)}
												loading="lazy"
												class="size-12 shrink-0 rounded-md object-cover sm:h-14 sm:w-20"
												alt=""
											/>
										{:else}<span
												class="flex size-11 shrink-0 items-center justify-center rounded-md bg-sand text-heading"
												><Icon name={icons[part.type]} class="size-5" /></span
											>{/if}
										<span class="min-w-0 flex-1">
											<span class="block text-xs text-body">{names[part.type]}</span>
											<span class="mt-1 line-clamp-2 font-semibold wrap-anywhere text-heading"
												>{title(part)}</span
											>
											{#if part.headingId && part.bodyId}<span
													class="mt-1 line-clamp-2 text-sm leading-relaxed wrap-anywhere text-body"
													>{articleText(part.bodyId)}</span
												>{/if}
										</span>
										<span class="action shrink-0"
											>Ubah<Icon name="chevron-down" class="size-4" /></span
										>
									</button>
								</div>
							{/if}
							{#if showDropAfter}
								<div
									aria-hidden="true"
									class="pointer-events-none absolute inset-x-0 -bottom-0.5 z-20 flex items-center"
								>
									<span class="-ml-1 size-2.5 rounded-full bg-gold-dark"></span>
									<span class="h-[3px] flex-1 bg-gold-dark"></span>
								</div>
							{/if}
						</div>
					{:else}
						<div class="p-6 text-center text-body">
							{#if query}Tidak ada bagian yang cocok. <button
									type="button"
									class="action"
									onclick={() => (query = '')}>Tampilkan semua</button
								>
							{:else}<p class="mb-3">Belum ada isi artikel.</p>
								<button
									type="button"
									class="btn btn--primary btn--sm"
									onclick={() => {
										insertAt = 0;
										add('section');
									}}>Mulai menulis</button
								>{/if}
						</div>
					{/each}
				</div>
			</section>
		</div>
		{#if drag?.active && form.blocks[drag.from]}
			{@const dragged = form.blocks[drag.from]}
			<div
				aria-hidden="true"
				class="surface pointer-events-none fixed z-50 flex items-center gap-3 px-4 py-3 shadow-lift ring-2 ring-gold-dark/50 sm:px-6"
				style="left: {drag.left}px; top: {drag.clientY - drag.offsetY}px; width: {drag.width}px;"
			>
				<Icon name="grip" class="size-5 shrink-0 text-gold-dark" />
				<span class="hidden w-5 shrink-0 text-sm text-muted tabular-nums sm:block"
					>{String(drag.from + 1).padStart(2, '0')}</span
				>
				<span class="min-w-0 flex-1">
					<span class="block text-xs text-body">{names[dragged.type]}</span>
					<span class="block truncate font-semibold text-heading">{title(dragged)}</span>
				</span>
			</div>
		{/if}
		{#if page.slug === 'sejarah'}<a
				class="mt-5 inline-flex min-h-11 items-center gap-2 text-sm text-heading underline"
				href={resolve('admin/pages/sejarah/preview')}
				target="_blank"
				rel="noopener">Lihat versi tersimpan<Icon name="external" class="size-4" /></a
			>{/if}
		<dialog
			bind:this={chooser}
			aria-label="Tambah bagian"
			class="m-auto max-h-[90dvh] w-[min(92vw,29rem)] rounded-lg bg-paper p-5 text-heading backdrop:bg-black/60"
		>
			<div class="flex items-center justify-between gap-3">
				<h2 class="title-sm">Tambah bagian</h2>
				<button type="button" class="action" onclick={() => chooser.close()}>Batal</button>
			</div>
			{#if form.blocks.length}
				<label class="my-4 block text-sm"
					>Letakkan di<select class="field-input" bind:value={insertAt}>
						<option value={0}>Awal artikel</option>
						{#each form.blocks as part, i (part.key)}
							<option value={i + 1}
								>{i + 1 === form.blocks.length
									? 'Akhir artikel'
									: 'Setelah ' + (i + 1) + ' · ' + title(part).slice(0, 42)}</option
							>
						{/each}</select
					></label
				>{/if}
			{#each kinds as kind (kind)}<button
					type="button"
					class="flex min-h-14 w-full items-center gap-3 border-t border-line/15 text-left font-medium hover:bg-gold/10"
					onclick={() => add(kind)}
					><Icon name={icons[kind]} class="size-5" />{names[kind]}<Icon
						name="chevron-right"
						class="ml-auto size-4"
					/></button
				>{/each}
		</dialog>
	</fieldset>
	<dialog
		bind:this={publish}
		aria-label="Konfirmasi penayangan"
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
<ConfirmDialog
	open={leaveUrl !== null}
	title="Perubahan belum disimpan"
	description={saving
		? 'Penyimpanan masih berlangsung. Jika keluar sekarang, perubahan terakhir mungkin belum tersimpan.'
		: 'Jika keluar sekarang, perubahan yang belum disimpan akan hilang.'}
	cancelLabel="Tetap di halaman"
	confirmLabel="Keluar dan buang"
	oncancel={cancelLeave}
	onconfirm={confirmLeave}
/>
<dialog
	bind:this={preview}
	aria-label="Pratinjau artikel"
	class="m-auto max-h-[90dvh] w-[min(94vw,48rem)] overflow-auto rounded-lg bg-paper text-body backdrop:bg-black/60"
>
	<div
		class="sticky top-0 flex items-center justify-between border-b border-line/15 bg-paper px-5 py-3"
	>
		<strong class="text-heading">Pratinjau artikel</strong><button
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
					{#if b.type === 'section' || b.type === 'paragraph'}<ArticleText
							value={b.bodyId}
						/>{:else}<p class="leading-relaxed whitespace-pre-line">{b.bodyId}</p>{/if}
				</section>
			{/if}
		{/each}
	</article>
	<div
		class="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-line/20 bg-paper p-4"
	>
		<p class="text-sm max-sm:hidden">
			{savedStatus === 'draft'
				? 'Periksa kembali tulisan dan foto sebelum tayang.'
				: 'Artikel ini sudah dapat dibaca pengunjung.'}
		</p>
		<button
			type="button"
			class="btn btn--outline btn--sm max-sm:w-full"
			onclick={() => {
				preview.close();
				publish.showModal();
			}}>{savedStatus === 'draft' ? 'Tayangkan artikel…' : 'Jadikan draf…'}</button
		>
	</div>
</dialog>

<style>
	.action {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		min-height: 2.75rem;
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--color-heading);
	}
	.editing {
		scroll-margin-top: 12rem;
		box-shadow: inset 3px 0 var(--color-gold-dark);
	}
	fieldset :global(.btn),
	dialog .btn {
		font-size: 0.875rem;
		text-transform: none;
		letter-spacing: normal;
	}
	fieldset :global(button),
	fieldset :global(input),
	fieldset :global(summary),
	fieldset :global(select),
	fieldset :global(textarea),
	fieldset :global([contenteditable]) {
		scroll-margin-top: 12rem;
	}
	@media (max-height: 540px) {
		.save-bar {
			position: static;
		}
	}
</style>
