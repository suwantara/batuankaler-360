<script lang="ts">
	import type { Locale } from '#lib/i18n/locales.ts';
	import type { TourScene } from '#lib/tour/scenes.ts';

	interface Node {
		scene: TourScene;
		index: number;
		x: number;
		y: number;
	}

	interface Edge {
		key: string;
		fromIndex: number;
		toIndex: number;
		active: boolean;
	}

	interface EdgeGeometry {
		key: string;
		active: boolean;
		x1: number;
		y1: number;
		x2: number;
		y2: number;
	}

	let {
		scenes,
		activeSceneId,
		onNavigate,
		lang,
		hint
	}: {
		scenes: TourScene[];
		activeSceneId: string;
		onNavigate: (sceneId: string) => void;
		lang: Locale;
		hint: string;
	} = $props();

	// Hubungan hotspot navigasi antar scene (graf berarah).
	const edges = $derived.by<Edge[]>(() => {
		const indexByScene = new Map(scenes.map((scene, index) => [scene.id, index]));
		const result: Edge[] = [];
		// Local deduplication only; this Set is not reactive state.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const seen = new Set<string>();

		scenes.forEach((scene, fromIndex) => {
			for (const hotspot of scene.hotspots) {
				if (hotspot.type !== 'navigation' || !hotspot.targetSceneId) continue;

				const toIndex = indexByScene.get(hotspot.targetSceneId);
				if (toIndex === undefined || toIndex === fromIndex) continue;

				const key = [fromIndex, toIndex].sort().join(':');
				if (seen.has(key)) continue;
				seen.add(key);

				result.push({
					key: `${fromIndex}:${toIndex}`,
					fromIndex,
					toIndex,
					active: activeSceneId === scene.id || activeSceneId === hotspot.targetSceneId
				});
			}
		});

		return result;
	});

	// Layout dinamis: force-directed mengikuti graf hotspot; tanpa hotspot,
	// scene disusun menyusuri jalur ular agar tetap terbaca sebagai alur.
	const { nodes, boxHeight, mode } = $derived.by(() => {
		const count = scenes.length;

		if (count === 0) {
			return { nodes: [] as Node[], boxHeight: 160, mode: 'serpentine' as const };
		}

		const serpentine = (): Node[] => {
			const perRow = Math.min(10, Math.max(4, Math.ceil(Math.sqrt(count * 1.6))));
			const rows = Math.ceil(count / perRow);

			return scenes.map((scene, index) => {
				const row = Math.floor(index / perRow);
				const col = index % perRow;
				const dir = row % 2 === 0 ? col : perRow - 1 - col;

				return {
					scene,
					index,
					x: ((dir + 0.5) / perRow) * 100,
					y: ((row + 0.5) / rows) * 100
				};
			});
		};

		const mode = edges.length > 0 && count > 2 ? 'force' : 'serpentine';

		if (mode === 'serpentine') {
			return {
				nodes: serpentine(),
				boxHeight: count <= 8 ? 160 : Math.ceil(count / nodesPerRow(count)) * 56,
				mode
			};
		}

		// Force-directed (Fruchterman-Reingold sederhana, deterministik):
		// node terhubung hotspot saling tarik, sisanya saling dorong.
		const positions = serpentine().map((node) => ({ x: node.x, y: node.y }));
		const edgePairs = edges.map((edge) => [edge.fromIndex, edge.toIndex] as const);
		const k = Math.sqrt(9000 / count);
		const iterations = 260;

		for (let iter = 0; iter < iterations; iter++) {
			const temp = Math.max(0.3, 8 * (1 - iter / iterations));
			const disp = positions.map(() => ({ x: 0, y: 0 }));

			for (let i = 0; i < count; i++) {
				for (let j = i + 1; j < count; j++) {
					const dx = positions[i].x - positions[j].x;
					const dy = positions[i].y - positions[j].y;
					const dist = Math.max(Math.hypot(dx, dy), 0.4);
					const force = (k * k) / dist;

					disp[i].x += (dx / dist) * force;
					disp[i].y += (dy / dist) * force;
					disp[j].x -= (dx / dist) * force;
					disp[j].y -= (dy / dist) * force;
				}
			}

			for (const [a, b] of edgePairs) {
				const dx = positions[a].x - positions[b].x;
				const dy = positions[a].y - positions[b].y;
				const dist = Math.max(Math.hypot(dx, dy), 0.4);
				const force = (dist * dist) / k;

				disp[a].x -= (dx / dist) * force;
				disp[a].y -= (dy / dist) * force;
				disp[b].x += (dx / dist) * force;
				disp[b].y += (dy / dist) * force;
			}

			positions.forEach((position, index) => {
				position.x += Math.max(-temp, Math.min(temp, disp[index].x));
				position.y += Math.max(-temp, Math.min(temp, disp[index].y));
				position.x = Math.max(3, Math.min(97, position.x));
				position.y = Math.max(4, Math.min(96, position.y));
			});
		}

		const nodes = scenes.map((scene, index) => ({
			scene,
			index,
			x: positions[index].x,
			y: positions[index].y
		}));

		return { nodes, boxHeight: 440, mode };
	});

	const nodesByScene = $derived(new Map(nodes.map((node) => [node.scene.id, node])));
	const compact = $derived(scenes.length > 12);
	const routePoints = $derived(nodes.map((node) => `${node.x},${node.y}`).join(' '));

	const edgesWithGeometry = $derived.by<EdgeGeometry[]>(() => {
		const result: EdgeGeometry[] = [];

		for (const edge of edges) {
			const from = nodesByScene.get(scenes[edge.fromIndex].id);
			const to = nodesByScene.get(scenes[edge.toIndex].id);

			if (!from || !to) continue;

			const dx = to.x - from.x;
			const dy = to.y - from.y;
			const len = Math.max(Math.hypot(dx, dy), 0.4);
			const pad = 6;

			result.push({
				key: edge.key,
				active: edge.active,
				x1: from.x + (dx / len) * pad,
				y1: from.y + (dy / len) * pad,
				x2: to.x - (dx / len) * pad,
				y2: to.y - (dy / len) * pad
			});
		}

		return result;
	});

	function title(scene: TourScene): string {
		return scene.translations[lang].title;
	}

	function number(index: number): string {
		return String(index + 1).padStart(2, '0');
	}

	function nodesPerRow(count: number): number {
		return Math.min(10, Math.max(4, Math.ceil(Math.sqrt(count * 1.6))));
	}
</script>

<div
	class="relative mt-3 w-full overflow-hidden border border-ivory/10 bg-ivory/[0.025]"
	style={`height:${boxHeight}px`}
>
	<svg
		viewBox="0 0 100 100"
		preserveAspectRatio="none"
		class="absolute inset-0 h-full w-full"
		aria-hidden="true"
	>
		<defs>
			<marker
				id="mm-arrow"
				viewBox="0 0 10 10"
				refX="8"
				refY="5"
				markerWidth="4.5"
				markerHeight="4.5"
				orient="auto-start-reverse"
			>
				<path d="M0,0 L10,5 L0,10 Z" fill="rgba(244, 238, 220, 0.5)" />
			</marker>
			<marker
				id="mm-arrow-active"
				viewBox="0 0 10 10"
				refX="8"
				refY="5"
				markerWidth="4.5"
				markerHeight="4.5"
				orient="auto-start-reverse"
			>
				<path d="M0,0 L10,5 L0,10 Z" fill="var(--color-gold)" />
			</marker>
		</defs>

		{#if mode === 'serpentine' && scenes.length > 1}
			<polyline
				points={routePoints}
				fill="none"
				stroke="rgba(244, 238, 220, 0.3)"
				stroke-width="0.7"
				stroke-linejoin="round"
				stroke-linecap="round"
				stroke-dasharray="1.5 1.5"
			/>
		{/if}

		{#each edgesWithGeometry as edge (edge.key)}
			<line
				x1={edge.x1}
				y1={edge.y1}
				x2={edge.x2}
				y2={edge.y2}
				vector-effect="non-scaling-stroke"
				stroke={edge.active ? 'var(--color-gold)' : 'rgba(244, 238, 220, 0.32)'}
				stroke-width={edge.active ? 2 : 1.5}
				marker-end={edge.active ? 'url(#mm-arrow-active)' : 'url(#mm-arrow)'}
			/>
		{/each}
	</svg>

	{#each nodes as node (node.scene.id)}
		{@const isActive = node.scene.id === activeSceneId}
		<button
			type="button"
			onclick={() => onNavigate(node.scene.id)}
			aria-pressed={isActive}
			aria-label={title(node.scene)}
			title={title(node.scene)}
			class="absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border font-display transition-colors {compact
				? 'h-7 w-7 text-[0.55rem]'
				: 'h-11 w-11 text-[0.65rem]'} {isActive
				? 'border-gold bg-gold text-ink'
				: 'border-ivory/40 bg-navy-deep text-ivory/65 hover:border-gold-light/60 hover:text-ivory'}"
			style={`left:${node.x}%;top:${node.y}%`}
		>
			{number(node.index)}
		</button>
	{/each}
</div>

<p class="mt-3 text-xs leading-relaxed text-ivory/55">{hint}</p>

<div class="scroll-slim mt-3 max-h-40 overflow-y-auto overscroll-contain">
	<ol class="grid gap-1">
		{#each nodes as node (node.scene.id)}
			<li>
				<button
					type="button"
					onclick={() => onNavigate(node.scene.id)}
					aria-pressed={node.scene.id === activeSceneId}
					class="flex min-h-11 w-full items-center gap-2 py-2 text-left text-xs transition-colors {node
						.scene.id === activeSceneId
						? 'text-gold-light'
						: 'text-ivory/55 hover:text-ivory'}"
				>
					<span class="font-display text-[0.65rem]">{number(node.index)}</span>
					<span class="truncate">{title(node.scene)}</span>
				</button>
			</li>
		{/each}
	</ol>
</div>
