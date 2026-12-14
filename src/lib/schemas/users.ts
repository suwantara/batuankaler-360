import { z } from 'zod';
export const roles = ['reviewer', 'editor', 'superadmin'] as const;
export const roleSchema = z.enum(roles);
export type Role = z.infer<typeof roleSchema>;
export const createUserSchema = z.object({
	name: z.string().trim().min(2).max(100),
	email: z.email().max(254).toLowerCase(),
	password: z.string().min(12).max(128),
	role: roleSchema
});
export const changeAccessSchema = z.object({
	id: z.string().min(1).max(255),
	role: roleSchema,
	isActive: z.enum(['true', 'false']).transform((value) => value === 'true')
});
