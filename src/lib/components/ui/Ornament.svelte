<script lang="ts">
	let { class: className = '' }: { class?: string } = $props();
</script>

<svg data-reveal="ornament" class={className} viewBox="0 0 240 12" fill="none" aria-hidden="true">
	<path d="M0 6h96" stroke="currentColor" stroke-width="1" />
	<circle cx="104" cy="6" r="1.2" fill="currentColor" />
	<path d="m120 1 5 5-5 5-5-5 5-5Z" stroke="currentColor" stroke-width="1" />
	<circle cx="136" cy="6" r="1.2" fill="currentColor" />
	<path d="M144 6h96" stroke="currentColor" stroke-width="1" />
</svg>
