<script lang="ts">
	import Icon from '#lib/components/ui/Icon.svelte';

	let {
		options,
		label = 'Scene tujuan',
		name = 'targetSceneId',
		placeholder = 'Cari nama atau nomor panorama',
		emptyLabel = '(Tidak ada)',
		onchoose,
		value = $bindable()
	}: {
		label?: string;
		name?: string;
		placeholder?: string;
		emptyLabel?: string;
		onchoose?: (id: string) => void;
		options: { id: string; label: string; thumbnail?: string }[];
		value: string;
	} = $props();

	const id = $props.id();
	let open = $state(false);
	let query = $state<string | null>(null);
	let active = $state(0);
	let list: HTMLDivElement | undefined = $state();
	const selected = $derived(options.find((item) => item.id === value));
	const matches = $derived.by(() => {
		const term = query?.trim().toLowerCase();
		if (!term) return [{ id: '', label: emptyLabel, thumbnail: undefined }, ...options];
		return options.filter((item) => item.label.toLowerCase().includes(term));
	});

	$effect(() => {
		const row = list?.children[active];
		if (list && row instanceof HTMLElement) {
			const top = row.offsetTop;
			const bottom = top + row.offsetHeight;
			if (top < list.scrollTop) list.scrollTop = top;
			else if (bottom > list.scrollTop + list.clientHeight)
				list.scrollTop = bottom - list.clientHeight;
		}
	});

	function show(): void {
		if (open) return;
		open = true;
		active = Math.max(
			0,
			matches.findIndex((item) => item.id === value)
		);
	}

	function close(): void {
		open = false;
		query = null;
	}

	function choose(sceneId: string): void {
		if (sceneId !== value) {
			value = sceneId;
			onchoose?.(sceneId);
		}
		close();
	}

	function handleKey(event: KeyboardEvent): void {
		if (event.isComposing) return;
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			if (!open) return show();
			active = Math.max(
				0,
				Math.min(matches.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1))
			);
		} else if (open && event.key === 'Enter') {
			event.preventDefault();
			if (matches[active]) choose(matches[active].id);
		} else if (open && event.key === 'Escape') {
			event.preventDefault();
			close();
		}
	}
</script>

<div>
	<label class="field-label" for={id}>{label}</label>
	<input type="hidden" {name} {value} />
	<div class="relative">
		<input
			{id}
			role="combobox"
			aria-autocomplete="list"
			aria-expanded={open}
			aria-controls="{id}-list"
			aria-activedescendant={open && matches[active] ? `${id}-${active}` : undefined}
			autocomplete="off"
			{placeholder}
			class="field-input pr-10!"
			value={query ?? selected?.label ?? ''}
			onfocus={(event) => {
				show();
				event.currentTarget.select();
			}}
			onclick={show}
			onblur={close}
			oninput={(event) => {
				query = event.currentTarget.value;
				active = 0;
				open = true;
				if (list) list.scrollTop = 0;
			}}
			onkeydown={handleKey}
		/>
		<Icon
			name="chevron-down"
			class="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-muted"
		/>
		{#if open}
			<div class="surface absolute inset-x-0 top-full z-30 mt-1 shadow-lg">
				<div
					id="{id}-list"
					role="listbox"
					aria-label="Pilihan {label}"
					bind:this={list}
					class="relative max-h-56 overflow-y-auto overscroll-contain"
				>
					{#each matches as option, index (option.id)}
						<button
							type="button"
							role="option"
							tabindex="-1"
							aria-selected={value === option.id}
							id="{id}-{index}"
							class="flex w-full items-center justify-between gap-2 px-3 py-3 text-left text-sm text-heading hover:bg-gold/15 {active ===
							index
								? 'bg-gold/20'
								: ''}"
							onmousedown={(event) => event.preventDefault()}
							onclick={() => choose(option.id)}
						>
							{#if option.thumbnail}<img
									class="h-11 w-16 shrink-0 rounded-xs object-cover"
									src={option.thumbnail}
									alt=""
									loading="lazy"
								/>{/if}
							<span class="min-w-0 flex-1 wrap-anywhere">{option.label}</span>
							{#if option.id === value}<Icon
									name="check"
									class="h-4 w-4 shrink-0 text-gold-dark"
								/>{/if}
						</button>
					{/each}
				</div>
				{#if matches.length === 0}<p class="p-3 text-sm text-muted" role="status">
						{name === 'targetSceneId' ? 'Lokasi tidak ditemukan.' : 'Tidak ada hasil.'}
					</p>{/if}
			</div>
		{/if}
	</div>
</div>
