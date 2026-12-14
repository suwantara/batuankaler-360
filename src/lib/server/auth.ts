import { ORIGIN, BETTER_AUTH_SECRET } from '$app/env/private';
import { betterAuth } from 'better-auth/minimal';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import { db } from '#lib/server/db/index.ts';

import { isActiveUser } from './services/users.ts';
export const auth = betterAuth({
	user: {
		additionalFields: {
			role: { type: 'string', input: false, defaultValue: 'reviewer' },
			isActive: { type: 'boolean', input: false, defaultValue: true }
		}
	},
	databaseHooks: {
		session: {
			create: {
				before: async (session) => ((await isActiveUser(session.userId)) ? undefined : false)
			}
		}
	},
	baseURL: ORIGIN,
	secret: BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, { provider: 'pg' }),
	emailAndPassword: {
		enabled: true,
		disableSignUp: true,
		minPasswordLength: 12
	},
	session: {
		expiresIn: 60 * 60 * 24 * 7,
		updateAge: 60 * 60 * 24
	},
	rateLimit: {
		enabled: true,
		window: 60,
		max: 10
	},
	plugins: [
		sveltekitCookies(getRequestEvent) // make sure this is the last plugin in the array
	]
});
