<script lang="ts">
	import { page } from '$app/state';
	import { prefersReducedMotion } from 'svelte/motion';
	import SiteFooter from '#lib/components/public/SiteFooter.svelte';
	import SiteHeader from '#lib/components/public/SiteHeader.svelte';
	import { dictionary } from '#lib/i18n/dictionary.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const content = $derived(dictionary[data.lang]);

	let main: HTMLElement;
	$effect(() => {
		const path = page.url.pathname;
		if (
			!path ||
			prefersReducedMotion.current ||
			!main.querySelector('[data-reveal], [data-parallax]')
		)
			return;
		let disposed = false;
		let cleanup: (() => void) | undefined;
		void import('#lib/components/public/scroll-motion.ts')
			.then(({ animateSections }) => {
				if (!disposed) cleanup = animateSections(main);
			})
			.catch(() => {
				/* Content remains readable if the optional animation chunk is unavailable. */
			});
		return () => {
			disposed = true;
			cleanup?.();
		};
	});
</script>

<a
	href="#main-content"
	class="sr-only left-0 m-0 focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-xs focus:bg-gold focus:px-5 focus:py-3 focus:text-xs focus:font-semibold focus:tracking-[0.1em] focus:text-ink focus:uppercase"
>
	{content.common.skipToContent}
</a>

<div lang={data.lang} class="flex min-h-dvh flex-col">
	<SiteHeader lang={data.lang} />

	<main bind:this={main} id="main-content" class="flex-1">
		{@render children()}
	</main>

	<SiteFooter lang={data.lang} />
</div>
