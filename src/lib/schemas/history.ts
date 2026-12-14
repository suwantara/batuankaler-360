import { z } from 'zod';
export const historyQuery = z.object({
	version: z.uuid().optional(),
	compare: z.uuid().optional()
});
export const restoreSchema = z.object({
	source: z.uuid(),
	current: z.uuid(),
	version: z.iso.datetime()
});
export type RestoreInput = z.infer<typeof restoreSchema>;
