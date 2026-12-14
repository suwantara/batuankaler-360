<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import { roles } from '#lib/schemas/users.ts';
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
	let expanded = $derived(!!form?.errors);
	let showPassword = $state(false);
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
</script>

<svelte:head><title>Pengguna | Admin</title></svelte:head>
<div class="grid min-w-0 gap-6">
	<header>
		<p class="eyebrow">Administrasi</p>
		<h1 class="display-lg mt-3 text-heading">Pengguna</h1>
		<p class="body-copy mt-3">
			Reviewer dapat melihat draf. Editor juga dapat mengubah dan menayangkan konten. Superadmin
			memiliki akses penuh.
		</p>
	</header>
	{#if form}<p role="status" class="alert {form.success ? 'alert--success' : 'alert--error'}">
			{form.message}
		</p>{/if}
	<details
		inert={!ready}
		ontoggle={(event) => {
			if (!event.currentTarget.open) showPassword = false;
		}}
		class="surface p-5"
		bind:open={expanded}
	>
		<summary class="title-sm cursor-pointer text-heading">Tambah akun</summary>
		<form method="POST" action="?/create" class="mt-5 grid gap-4 sm:grid-cols-2">
			{#each [{ name: 'name', label: 'Nama', type: 'text' }, { name: 'email', label: 'Email', type: 'email' }] as field (field.name)}
				<label
					><span class="field-label">{field.label}</span><input
						class="field-input"
						name={field.name}
						type={field.type}
						required
						minlength="2"
						autocomplete="off"
					/>
					{#if form?.errors && Object.keys(form.errors).includes(field.name)}<span
							class="field-error">{field.label} tidak valid.</span
						>{/if}</label
				>
			{/each}
			<div>
				<label class="field-label" for="new-user-password">Kata sandi (12–128 karakter)</label>
				<div class="relative mt-2">
					<input
						id="new-user-password"
						type={showPassword ? 'text' : 'password'}
						name="password"
						autocomplete="new-password"
						required
						minlength="12"
						maxlength="128"
						class="field-input mt-0 pr-12"
					/>
					<button
						type="button"
						class="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted transition-colors hover:text-heading"
						onclick={() => (showPassword = !showPassword)}
						aria-label={showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
						aria-controls="new-user-password"
					>
						{#key showPassword}<Icon
								name={showPassword ? 'eye-off' : 'eye'}
								class="h-4 w-4"
							/>{/key}
					</button>
				</div>
				{#if form?.errors && 'password' in form.errors}<span class="field-error"
						>Kata sandi harus terdiri dari 12–128 karakter.</span
					>{/if}
			</div>
			<label
				><span class="field-label">Peran</span><select class="field-input" name="role"
					>{#each roles as role (role)}<option>{role}</option>{/each}</select
				></label
			>
			<button type="submit" class="btn btn--primary w-fit">Buat akun</button>
		</form>
	</details>
	<section class="surface min-w-0 p-5">
		<h2 class="title-sm text-heading">Daftar pengguna ({data.members.length})</h2>
		<p class="field-help mb-4">Perubahan akses akan mengakhiri semua sesi akun tersebut.</p>
		{#each data.members as member (member.id)}
			<form
				method="POST"
				action="?/access"
				class="grid items-center gap-3 border-t border-charcoal/10 py-4 lg:grid-cols-[1fr_10rem_9rem_auto]"
			>
				<input type="hidden" name="id" value={member.id} />
				<div class="min-w-0 wrap-anywhere">
					<strong class="text-heading">{member.name}</strong>
					<p class="text-sm text-muted">{member.email}</p>
				</div>
				{#if member.id === data.user?.id}<span class="badge badge--published w-fit"
						>superadmin · Anda</span
					>
				{:else}
					<select name="role" class="field-input" aria-label="Peran {member.email}"
						>{#each roles as role (role)}<option selected={member.role === role}>{role}</option
							>{/each}</select
					>
					<select name="isActive" class="field-input" aria-label="Status {member.email}"
						><option value="true" selected={member.isActive}>Aktif</option><option
							value="false"
							selected={!member.isActive}>Nonaktif</option
						></select
					>
					<button class="btn btn--outline btn--sm" type="submit">Simpan</button>
				{/if}
			</form>
		{/each}
	</section>
</div>
