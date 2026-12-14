<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import AreaForm from '#lib/components/admin/AreaForm.svelte';
	import ConfirmDeleteForm from '#lib/components/admin/ConfirmDeleteForm.svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import { localeHref } from '#lib/i18n/index.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const values = $derived(form?.values ?? data.values);
	const status = $derived(data.area.status);
	const reviewer = $derived(data.user?.role === 'reviewer');
	const created = $derived(page.url.searchParams.has('created'));
</script>

<svelte:head>
	<title>{reviewer ? 'Detail' : 'Edit'} Area | Admin Pura Batuan Kaler 360</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
		<div>
			<p class="eyebrow">Konten</p>
			<div class="mt-4 flex flex-wrap items-center gap-3">
				<h1 class="display-lg text-heading">{reviewer ? 'Detail' : 'Edit'} area</h1>
				<span class="badge {status === 'published' ? 'badge--published' : 'badge--draft'}">
					{status === 'published' ? 'Tayang' : 'Draf'}
				</span>
			</div>
			<p class="body-copy mt-3 max-w-2xl wrap-anywhere">
				{data.area.translations.id.title || data.area.slug} · {data.area.sceneCount} scene
			</p>
		</div>

		<div class="flex flex-wrap gap-2">
			{#if data.area.status === 'published'}
				<a href={localeHref('id', `/area/${data.area.slug}`)} class="btn btn--outline btn--sm">
					<Icon name="eye" class="h-3.5 w-3.5" />
					Lihat area
				</a>
			{/if}
			<a href={resolve('admin/areas')} class="btn btn--outline btn--sm">
				<Icon name="arrow-left" class="h-3.5 w-3.5" />
				Kembali ke area
			</a>
		</div>
	</header>

	{#if form?.success || (!form && created)}
		<div class="alert alert--success" role="status">Area berhasil disimpan.</div>
	{/if}

	{#if form?.deleteError}
		<div class="alert alert--error" role="alert">{form.deleteError}</div>
	{/if}

	<AreaForm {reviewer} {values} errors={form?.errors} action="?/save" submitLabel="Simpan area" />

	{#if data.user?.role === 'superadmin'}<section class="surface border border-danger/20 p-5 sm:p-6">
			<div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h2 class="title-sm text-heading">Hapus area</h2>
					<p class="field-help">
						{#if data.area.sceneCount}Pindahkan {data.area.sceneCount} scene ke area lain sebelum menghapus
							area ini.{:else}Penghapusan area bersifat permanen.{/if}
					</p>
				</div>
				{#if !data.area.sceneCount}<ConfirmDeleteForm
						action="?/delete"
						fields={{}}
						buttonLabel="Hapus area"
						confirmTitle="Hapus area ini?"
						confirmDescription="Area akan dihapus permanen. Tindakan ini tidak dapat dibatalkan."
					/>{/if}
			</div>
		</section>{/if}
</div>
