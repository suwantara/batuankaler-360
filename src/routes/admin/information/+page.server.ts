import { requireSuperadmin } from '#lib/server/permissions.ts';
import { fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { informationSchema, collectFieldErrors } from '#lib/schemas/scene.ts';
import { AppError } from '#lib/server/errors.ts';
import {
	listInformation,
	writeInformation,
	deleteInformation
} from '#lib/server/services/information.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ points: await listInformation() });

const schema = informationSchema.extend({ id: z.uuid().optional() });
export const actions: Actions = {
	save: async ({ request }) => {
		const raw = Object.fromEntries(await request.formData());
		const result = schema.safeParse(raw);
		const id = typeof raw.id === 'string' ? raw.id : null;
		if (!result.success)
			return fail(400, { id, errors: collectFieldErrors(result.error), values: raw });
		try {
			await writeInformation(result.data, result.data.id);
		} catch (cause) {
			if (cause instanceof AppError)
				return fail(cause.status, { id, errors: { form: cause.message } });
			throw cause;
		}
		redirect(303, '/admin/information?saved=1');
	},
	delete: async ({ locals, request }) => {
		requireSuperadmin(locals);
		const id = z.uuid().safeParse((await request.formData()).get('id'));
		if (!id.success) return fail(400, { id: null, errors: { form: 'ID tidak valid.' } });
		try {
			await deleteInformation(id.data);
		} catch (cause) {
			if (cause instanceof AppError)
				return fail(cause.status, { id: id.data, errors: { form: cause.message } });
			throw cause;
		}
		redirect(303, '/admin/information?deleted=1');
	}
};
