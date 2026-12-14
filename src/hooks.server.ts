import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { canAccess } from '#lib/server/permissions.ts';
import { roleSchema } from '#lib/schemas/users.ts';
import { error, redirect } from '@sveltejs/kit';
import { building } from '$app/env';
import { auth } from '#lib/server/auth.ts';
import { svelteKitHandler } from 'better-auth/svelte-kit';

const SESSION_COOKIES = ['better-auth.session_token', '__Secure-better-auth.session_token'];

function documentLanguage(path: string): 'id' | 'en' {
	return path === '/en' || path.startsWith('/en/') ? 'en' : 'id';
}

function applySecurityHeaders(response: Response, url: URL): Response {
	const headers = response.headers;

	headers.set('X-Content-Type-Options', 'nosniff');
	headers.set('X-Frame-Options', 'DENY');
	headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	headers.set('Cross-Origin-Opener-Policy', 'same-origin');
	headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

	if (url.protocol === 'https:') {
		headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
	}

	if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) {
		headers.set('X-Robots-Tag', 'noindex, nofollow');
	}

	return response;
}

export const handle: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;
	const hasSessionCookie = SESSION_COOKIES.some((name) => event.cookies.get(name));

	if (hasSessionCookie) {
		const session = await auth.api.getSession({ headers: event.request.headers });

		const role = roleSchema.safeParse(session?.user.role);
		if (session?.user.isActive && role.success) {
			event.locals.session = session.session;
			event.locals.user = { ...session.user, role: role.data };
		}
	}

	const route = event.route.id ?? path;
	if (route === '/admin' || route.startsWith('/admin/')) {
		if (event.locals.user && !canAccess(event.locals.user.role, route, event.request.method))
			error(403, 'Anda tidak memiliki izin untuk tindakan ini.');
		if (!event.locals.user && route !== '/admin/login') {
			const redirectTo = `${path}${event.url.search}`;
			return redirect(303, `/admin/login?redirectTo=${encodeURIComponent(redirectTo)}`);
		}

		if (event.locals.user && route === '/admin/login') {
			return redirect(303, '/admin/dashboard');
		}
	}

	return applySecurityHeaders(
		await svelteKitHandler({
			event,
			resolve: (event) =>
				resolve(event, {
					transformPageChunk: ({ html }) =>
						html.replace('%sveltekit.html.lang%', documentLanguage(path))
				}),
			auth,
			building
		}),
		event.url
	);
};

export const handleError: HandleServerError = ({ kind, error }) => {
	if (kind === 'unknown' || ((kind === 'app' || kind === 'framework') && error.status >= 500)) {
		console.error(error);
	}

	if (kind === 'app' || kind === 'framework') {
		return { message: error.message };
	}

	return { message: 'Terjadi kesalahan pada server.' };
};
