import { test, expect } from 'vitest';
import { canAccess, requireSuperadmin } from './permissions.ts';
import { createUserSchema, changeAccessSchema } from '../schemas/users.ts';
test('restricts sensitive operations to superadmin', () => {
	for (const role of ['editor', 'reviewer'] as const) {
		expect(canAccess(role, '/admin/users', 'GET')).toBe(false);
		expect(canAccess(role, '/admin/settings/backup', 'GET')).toBe(false);
		expect(canAccess(role, '/admin/settings', 'POST')).toBe(true);
		expect(canAccess(role, '/admin/media', 'GET')).toBe(true);
	}
	expect(() => requireSuperadmin({})).toThrow();
	expect(canAccess('superadmin', '/admin/users', 'POST')).toBe(true);
});
test('only writers can publish and upload', () => {
	for (const route of [
		'/admin/scenes/[id]',
		'/admin/media/upload/api',
		'/admin/media/[id]/thumbnail'
	]) {
		expect(canAccess('editor', route, 'POST')).toBe(true);
		expect(canAccess('reviewer', route, 'POST')).toBe(false);
	}
});
test('parses explicit status and rejects invalid roles and short passwords', () => {
	const input = { id: 'abc', isActive: 'false', role: 'editor' };
	expect(changeAccessSchema.parse(input).isActive).toBe(false);
	expect(changeAccessSchema.safeParse({ ...input, role: 'root' }).success).toBe(false);
	expect(
		createUserSchema.safeParse({
			name: 'Test',
			email: 'test@example.com',
			password: 'short',
			role: 'editor'
		}).success
	).toBe(false);
});
