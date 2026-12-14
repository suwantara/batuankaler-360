<script lang="ts">
	import { resolve } from '$app/paths';
	import PageIntro from '#lib/components/public/PageIntro.svelte';
	import SitePageArticle from '#lib/components/public/SitePageArticle.svelte';
	import { dictionary } from '#lib/i18n/dictionary.ts';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
</script>

<svelte:head
	><title>Pratinjau Sejarah | Admin</title><meta
		name="robots"
		content="noindex,nofollow"
	/></svelte:head
>
<div class="mb-5 flex flex-wrap items-center justify-between gap-4">
	<h1 class="title-sm text-heading">Pratinjau naskah tersimpan</h1>
	<a class="btn btn--outline" href={resolve('admin/pages/sejarah')}>Kembali ke editor</a>
</div>
<PageIntro
	eyebrow={data.page.eyebrow}
	title={data.page.title}
	description={data.page.description}
/>
<SitePageArticle page={data.page} labels={dictionary.id.pages.sejarah} lang="id" />
