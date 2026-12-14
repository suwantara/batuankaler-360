import { error } from '@sveltejs/kit';
import type { Role } from '#lib/schemas/users.ts';

export function canAccess(role: Role, route: string, method: string): boolean {
	if (role === 'superadmin') return true;
	if (route.startsWith('/admin/users') || route.startsWith('/admin/settings/')) return false;
	if (route === '/admin/settings' || route === '/admin/logout') return true;
	return role === 'editor' || method === 'GET' || method === 'HEAD';
}
export function requireSuperadmin(locals: App.Locals): void {
	if (locals.user?.role !== 'superadmin') error(403, 'Akses khusus administrator utama.');
}
