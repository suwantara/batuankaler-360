import { hashPassword } from 'better-auth/crypto';
import { eq, asc } from 'drizzle-orm';
import type { z } from 'zod';
import type { createUserSchema, changeAccessSchema } from '#lib/schemas/users.ts';
import { db } from '../db/index.ts';
import { user, session, account } from '../db/schema.ts';
import { ConflictError, NotFoundError } from '../errors.ts';

type Member = Pick<typeof user.$inferSelect, 'id' | 'name' | 'email' | 'role' | 'isActive'>;

export async function isActiveUser(id: string): Promise<boolean> {
	const [row] = await db.select({ active: user.isActive }).from(user).where(eq(user.id, id));
	return row?.active === true;
}

export async function listUsers(): Promise<Member[]> {
	return db
		.select({
			id: user.id,
			name: user.name,
			email: user.email,
			role: user.role,
			isActive: user.isActive
		})
		.from(user)
		.orderBy(asc(user.name));
}

export async function createUser(input: z.infer<typeof createUserSchema>): Promise<void> {
	const { password, ...fields } = input;
	const hash = await hashPassword(password);
	await db.transaction(async (tx) => {
		const id = crypto.randomUUID();
		const rows = await tx
			.insert(user)
			.values({ ...fields, id })
			.onConflictDoNothing({ target: user.email })
			.returning({ id: user.id });
		if (!rows.length) throw new ConflictError('Email sudah digunakan.');
		await tx.insert(account).values({
			id: crypto.randomUUID(),
			userId: id,
			accountId: id,
			providerId: 'credential',
			password: hash
		});
	});
}

export async function changeAccess(
	actorId: string,
	input: z.infer<typeof changeAccessSchema>
): Promise<void> {
	if (actorId === input.id) throw new ConflictError('Anda tidak dapat mengubah akses sendiri.');
	await db.transaction(async (tx) => {
		// Serialize changes so two administrators cannot simultaneously disable each other.
		const members = await tx
			.select({ id: user.id, role: user.role, active: user.isActive })
			.from(user)
			.orderBy(user.id)
			.for('update');
		if (!members.some((m) => m.id === actorId && m.active && m.role === 'superadmin'))
			throw new ConflictError('Akses administrator telah berubah.');
		const { id, ...fields } = input;
		const target = members.find((m) => m.id === id);
		if (!target) throw new NotFoundError('Akun tidak ditemukan.');
		if (target.role === fields.role && target.active === fields.isActive) return;
		await tx.update(user).set(fields).where(eq(user.id, id));
		await tx.delete(session).where(eq(session.userId, id));
	});
}
