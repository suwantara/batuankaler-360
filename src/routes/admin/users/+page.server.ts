import { fail, error } from '@sveltejs/kit';
import { createUserSchema, changeAccessSchema } from '#lib/schemas/users.ts';
import { listUsers, createUser, changeAccess } from '#lib/server/services/users.ts';
import { AppError } from '#lib/server/errors.ts';
import type { Actions, PageServerLoad } from './$types';
export const load: PageServerLoad = async () => ({ members: await listUsers() });
export const actions: Actions = {
	create: async ({ request }) => {
		const parsed = createUserSchema.safeParse(Object.fromEntries(await request.formData()));
		if (!parsed.success)
			return fail(400, {
				errors: parsed.error.flatten().fieldErrors,
				message: 'Periksa kembali data akun.'
			});
		try {
			await createUser(parsed.data);
		} catch (cause) {
			if (cause instanceof AppError)
				return fail(cause.status, { errors: { email: [cause.message] }, message: cause.message });
			throw cause;
		}
		return { errors: null, success: true, message: 'Akun berhasil dibuat.' };
	},
	access: async ({ request, locals }) => {
		if (!locals.user) error(401);
		const parsed = changeAccessSchema.safeParse(Object.fromEntries(await request.formData()));
		if (!parsed.success) return fail(400, { errors: null, message: 'Data akses tidak valid.' });
		try {
			await changeAccess(locals.user.id, parsed.data);
		} catch (cause) {
			if (cause instanceof AppError)
				return fail(cause.status, { errors: null, message: cause.message });
			throw cause;
		}
		return { errors: null, success: true, message: 'Akses akun disimpan.' };
	}
};
