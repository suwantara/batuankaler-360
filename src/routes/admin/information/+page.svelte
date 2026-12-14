<script lang="ts">
	import { page } from '$app/state';
	import ConfirmDeleteForm from '#lib/components/admin/ConfirmDeleteForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let search = $state('');
	const term = $derived(search.trim().toLowerCase());
	const visible = $derived(
		data.points.filter(
			(point) =>
				!term ||
				point.translations.some((t) => t.title.toLowerCase().includes(term)) ||
				point.placements.some((p) => p.scene.slug.includes(term))
		)
	);
</script>

<svelte:head><title>Bank Informasi | Admin Pura Batuan Kaler 360</title></svelte:head>
<div class="flex flex-col gap-5">
	<header>
		<p class="eyebrow">Konten bersama</p>
		<h1 class="display-lg mt-4 text-heading">Bank Informasi</h1>
		<p class="body-copy mt-3 max-w-2xl">
			Perubahan judul dan deskripsi berlaku untuk semua titik yang terhubung. Label dan posisi
			diatur per hotspot.
		</p>
	</header>
	{#if form?.errors}
		<div role="alert" class="alert alert--error">{Object.values(form.errors).join(' ')}</div>
	{:else if page.url.searchParams.get('saved') === '1'}
		<p role="status" class="alert alert--success">Informasi berhasil disimpan.</p>
	{/if}
	<input
		class="field-input"
		type="search"
		aria-label="Cari informasi"
		placeholder="Cari judul atau slug scene…"
		bind:value={search}
	/>
	{#each [null, ...visible] as point (point?.id ?? 'new')}
		<details class="surface p-5" open={form?.id === (point?.id ?? null)}>
			<summary
				class="cursor-pointer text-heading {point
					? ''
					: 'list-none [&::-webkit-details-marker]:hidden'}"
			>
				<strong
					>{point
						? (point.translations.find((t) => t.locale === 'id')?.title ?? point.id)
						: '+ Tambah informasi'}</strong
				>
				{#if point}<span class="badge badge--quiet ml-2">{point.placements.length} titik</span>{/if}
			</summary>
			{#if point?.placements.length}<p class="field-help mt-3">
					Digunakan di {point.placements.map((p) => p.scene.slug).join(', ')}.
				</p>{/if}
			<form method="POST" action="?/save" class="mt-4 flex flex-col gap-4">
				{#if point}<input type="hidden" name="id" value={point.id} />{/if}
				<div class="grid gap-4 sm:grid-cols-2">
					{#each ['id', 'en'] as locale (locale)}
						{@const text = point?.translations.find((t) => t.locale === locale)}
						{@const suffix = locale === 'id' ? 'Id' : 'En'}
						{@const values = form?.id === (point?.id ?? null) ? form?.values : undefined}
						<div>
							<label class="block"
								><span class="field-label">Judul {locale.toUpperCase()}</span><input
									class="field-input"
									required
									maxlength="200"
									name="title{suffix}"
									value={values?.['title' + suffix] ?? text?.title ?? ''}
								/></label
							>
							<label class="mt-3 block"
								><span class="field-label">Deskripsi {locale.toUpperCase()}</span><textarea
									class="field-input"
									required
									rows="5"
									maxlength="5000"
									name="body{suffix}"
									value={String(values?.['body' + suffix] ?? text?.description ?? '')}
								></textarea></label
							>
						</div>
					{/each}
				</div>
				<button type="submit" class="btn btn--primary btn--sm w-fit">Simpan informasi</button>
			</form>
			{#if point && !point.placements.length}
				<ConfirmDeleteForm
					action="?/delete"
					fields={{ id: point.id }}
					buttonLabel="Hapus informasi"
					formClass="mt-4"
					confirmTitle="Hapus informasi yang tidak digunakan?"
				/>
			{/if}
		</details>
	{/each}
	{#if !visible.length}<p class="text-sm text-muted">
			{term ? 'Informasi tidak ditemukan.' : 'Belum ada informasi.'}
		</p>{/if}
</div>
