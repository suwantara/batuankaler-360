<script lang="ts">
	import Icon from '#lib/components/ui/Icon.svelte';
	import type { AreaFormValues } from '#lib/schemas/area.ts';

	let {
		values,
		reviewer = false,
		errors = {},
		action,
		submitLabel
	}: {
		values: AreaFormValues;
		reviewer?: boolean;
		errors?: Record<string, string>;
		action: string;
		submitLabel: string;
	} = $props();

	// Local editable copy; reset when a form action returns new values.
	// svelte-ignore state_referenced_locally
	let form = $state<AreaFormValues>({ ...values });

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
		form = { ...values };
	});

	function errorFor(name: keyof AreaFormValues): string | undefined {
		return errors[name];
	}
</script>

<form method="POST" {action} class="flex flex-col gap-5">
	{#if errors.form}
		<div class="alert alert--error" role="alert">{errors.form}</div>
	{/if}

	<fieldset
		disabled={reviewer}
		class="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,32%)]"
	>
		<legend class="sr-only">Informasi area</legend>
		<section class="surface p-5 sm:p-6">
			<div class="flex items-baseline gap-3 border-b border-charcoal/10 pb-4">
				<span class="font-display text-lg leading-none text-gold-dark">01</span>
				<div>
					<h2 class="title-sm text-heading">Konten area</h2>
					<p class="field-help">Judul dan deskripsi bahasa Indonesia wajib diisi untuk tayang.</p>
				</div>
			</div>

			<div class="mt-5 grid gap-6">
				<div class="flex flex-col gap-4">
					<p class="meta text-gold-dark">Bahasa Indonesia</p>

					<label class="block">
						<span class="field-label">Judul area</span>
						<input
							type="text"
							name="titleId"
							bind:value={form.titleId}
							maxlength="200"
							class="field-input"
							placeholder="Jaba Pura"
						/>
						{#if errorFor('titleId')}
							<p class="field-error mt-1.5" role="alert">{errorFor('titleId')}</p>
						{/if}
					</label>

					<label class="block">
						<span class="field-label">Deskripsi</span>
						<textarea
							name="descriptionId"
							bind:value={form.descriptionId}
							rows="4"
							maxlength="5000"
							class="field-input"></textarea>
						{#if errorFor('descriptionId')}
							<p class="field-error mt-1.5" role="alert">{errorFor('descriptionId')}</p>
						{/if}
					</label>
				</div>

				<div class="flex flex-col gap-4 border-t border-charcoal/10 pt-5">
					<div>
						<p class="meta text-gold-dark">Bahasa Inggris · Opsional</p>
						<p class="mt-1.5 text-xs leading-relaxed text-muted">
							Bagian yang kosong akan menggunakan teks bahasa Indonesia.
						</p>
					</div>

					<label class="block">
						<span class="field-label">Judul area (EN)</span>
						<input
							type="text"
							name="titleEn"
							bind:value={form.titleEn}
							maxlength="200"
							class="field-input"
							placeholder="Jaba Pura"
						/>
						{#if errorFor('titleEn')}
							<p class="field-error mt-1.5" role="alert">{errorFor('titleEn')}</p>
						{/if}
					</label>

					<label class="block">
						<span class="field-label">Deskripsi (EN)</span>
						<textarea
							name="descriptionEn"
							bind:value={form.descriptionEn}
							rows="4"
							maxlength="5000"
							class="field-input"></textarea>
						{#if errorFor('descriptionEn')}
							<p class="field-error mt-1.5" role="alert">{errorFor('descriptionEn')}</p>
						{/if}
					</label>
				</div>
			</div>
		</section>
		<div class="grid min-w-0 gap-4 lg:sticky lg:top-36">
			<section class="surface p-5 sm:p-6">
				<div class="flex items-baseline gap-3 border-b border-charcoal/10 pb-4">
					<span class="font-display text-lg leading-none text-gold-dark">02</span>
					<div>
						<h2 class="title-sm text-heading">Publikasi</h2>
					</div>
				</div>

				<div class="mt-5 grid gap-5">
					<label class="block">
						<span class="field-label">Slug</span>
						<input
							type="text"
							name="slug"
							bind:value={form.slug}
							required
							maxlength="120"
							class="field-input"
							placeholder="jaba-pura"
						/>
						{#if errorFor('slug')}
							<p class="field-error mt-1.5" role="alert">{errorFor('slug')}</p>
						{:else}
							<span class="field-help">Huruf kecil, angka, dan tanda hubung.</span><span
								class="mt-2 block text-xs wrap-anywhere text-muted"
								>/id/area/{form.slug || '…'}</span
							>
						{/if}
					</label>

					<label class="block">
						<span class="field-label">Status</span>
						<select name="status" bind:value={form.status} class="field-input">
							<option value="draft">Draf</option>
							<option value="published">Tayang</option>
						</select>
						<span class="field-help"
							>{form.status === 'published'
								? 'Area akan terlihat di situs setelah disimpan.'
								: 'Draf hanya terlihat di panel admin.'}</span
						>
					</label>

					<label class="block">
						<span class="field-label">Urutan tampil</span>
						<input
							type="number"
							name="sortOrder"
							bind:value={form.sortOrder}
							min="0"
							max="10000"
							class="field-input"
						/>
						<span class="field-help"
							>Angka lebih kecil tampil lebih dahulu.{#if errorFor('sortOrder')}<span
									class="field-error"
									role="alert">{errorFor('sortOrder')}</span
								>{/if}</span
						>
					</label>
				</div>
			</section>
			{#if !reviewer}<button type="submit" class="btn btn--primary"
					>{submitLabel}<Icon name="check" class="h-4 w-4" /></button
				>{/if}
		</div>
	</fieldset>
</form>
