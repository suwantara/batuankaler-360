<script lang="ts">
	import { resolve } from '$app/paths';
	import ArticleEditor from '#lib/components/admin/ArticleEditor.svelte';
	import PageContentForm from '#lib/components/admin/PageContentForm.svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import { localeHref } from '#lib/i18n/index.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const values = $derived(form?.values ?? data.values);
	const status = $derived(values.status);
	const title = $derived(values.titleId.trim() || data.definition.label);
	const updatedAt = $derived(form?.updatedAt ?? data.page.updatedAt);
	const updatedLabel = $derived(
		new Intl.DateTimeFormat('id-ID', {
			dateStyle: 'medium',
			timeZone: 'Asia/Makassar'
		}).format(new Date(updatedAt))
	);
</script>

<svelte:head>
	<title>{title} | Admin Pura Batuan Kaler 360</title>
</svelte:head>

{#if data.definition.kind === 'article'}
	{#key data.page.id}<ArticleEditor
			page={data.page}
			gallery={data.gallery}
			label={data.definition.label}
			values={data.values}
		/>{/key}
{:else}
	<div class="mx-auto grid max-w-3xl gap-5">
		<a
			class="inline-flex min-h-11 w-fit items-center gap-2 text-sm text-heading underline"
			href={resolve('admin/pages')}><Icon name="arrow-left" class="size-4" />Semua halaman</a
		>
		<header>
			<h1 class="display-md text-heading">Ubah {data.definition.label}</h1>
			<p class="body-copy mt-2">Ubah judul dan pengantar halaman di sini.</p>
			<div class="mt-2 flex flex-wrap items-center gap-x-5 text-sm text-heading">
				<a
					class="inline-flex min-h-11 items-center gap-2 underline"
					href={data.definition.kind === 'index'
						? resolve('admin/areas')
						: resolve('admin/gallery')}
					>{data.definition.kind === 'index' ? 'Kelola daftar area' : 'Kelola foto galeri'}<Icon
						name="arrow-right"
						class="size-4"
					/></a
				>
				{#if status === 'published'}{#each ['id', 'en'] as lang (lang)}
						<a
							class="inline-flex min-h-11 items-center gap-1 underline"
							href={localeHref(lang === 'en' ? 'en' : 'id', data.definition.path)}
							>Lihat versi {lang === 'en' ? 'Inggris' : 'Indonesia'}<Icon
								name="external"
								class="size-4"
							/></a
						>
					{/each}{/if}
				<span class="text-xs text-muted">Diubah {updatedLabel}</span>
			</div>
		</header>
		{#if form?.success}
			<div class="alert alert--success" role="status">Halaman berhasil disimpan.</div>
		{/if}

		<PageContentForm
			pageId={data.page.id}
			revision={data.page.hasPublishedVersion}
			{values}
			errors={form?.errors}
			action="?/save"
			kind={data.definition.kind}
		/>
	</div>
{/if}
