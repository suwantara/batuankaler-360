<script lang="ts">
	import { roles } from '#lib/schemas/users.ts';
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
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
	<details class="surface p-5" open={!!form?.errors}>
		<summary class="title-sm cursor-pointer text-heading">Tambah akun</summary>
		<form method="POST" action="?/create" class="mt-5 grid gap-4 sm:grid-cols-2">
			{#each [{ name: 'name', label: 'Nama', type: 'text' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'password', label: 'Kata sandi (12–128 karakter)', type: 'password' }] as field (field.name)}
				<label
					><span class="field-label">{field.label}</span><input
						class="field-input"
						name={field.name}
						type={field.type}
						required
						minlength={field.name === 'password' ? 12 : 2}
						autocomplete={field.name === 'password' ? 'new-password' : 'off'}
					/>
					{#if form?.errors && Object.keys(form.errors).includes(field.name)}<span
							class="field-error">{field.label} tidak valid.</span
						>{/if}</label
				>
			{/each}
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
