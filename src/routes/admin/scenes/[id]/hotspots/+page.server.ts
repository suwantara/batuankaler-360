import { requireSuperadmin } from '#lib/server/permissions.ts';
import { z } from 'zod';
import { listInformation } from '#lib/server/services/information.ts';
import { error, fail, redirect } from '@sveltejs/kit';
import {
	collectFieldErrors,
	hotspotFormSchema,
	type HotspotFormInput,
	type HotspotFormValues
} from '#lib/schemas/scene.ts';
import {
	createHotspot,
	listAllHotspotsForAdmin,
	deleteHotspot,
	updateHotspot,
	type HotspotInput
} from '#lib/server/services/hotspot.ts';
import {
	degreesToRadians,
	getSceneForAdmin,
	listScenesForAdmin
} from '#lib/server/services/scene.ts';
import { AppError } from '#lib/server/errors.ts';
import type { Actions, PageServerLoad } from './$types';

async function readForm(request: Request): Promise<Record<string, string>> {
	const parsed = z
		.record(z.string(), z.string())
		.safeParse(Object.fromEntries(await request.formData()));
	if (!parsed.success) error(400, 'Data hotspot tidak valid.');
	return parsed.data;
}

function rawToFormValues(raw: Record<string, string>): HotspotFormValues {
	const type = raw.type === 'navigation' || raw.type === 'external' ? raw.type : 'information';

	return {
		type,
		informationPointId: raw.informationPointId ?? '',
		createReturn: raw.createReturn === 'on',
		customArrival: raw.customArrival === 'on',
		arrivalYaw: raw.arrivalYaw ?? '',
		arrivalPitch: raw.arrivalPitch ?? '',
		returnYaw: raw.returnYaw ?? '',
		returnPitch: raw.returnPitch ?? '',
		targetSceneId: raw.targetSceneId ?? '',
		yaw: raw.yaw ?? '0',
		pitch: raw.pitch ?? '0',
		sortOrder: raw.sortOrder ?? '0',
		isActive: raw.isActive === 'on' || raw.isActive === 'true',
		labelId: raw.labelId ?? '',
		titleId: raw.titleId ?? '',
		bodyId: raw.bodyId ?? '',
		labelEn: raw.labelEn ?? '',
		titleEn: raw.titleEn ?? '',
		bodyEn: raw.bodyEn ?? '',
		externalUrl: raw.externalUrl ?? ''
	};
}

function toHotspotInput(data: HotspotFormInput, sceneId: string): HotspotInput {
	return {
		sceneId,
		type: data.type,
		targetSceneId: data.targetSceneId,
		informationPointId: data.informationPointId,
		arrival:
			data.arrivalYaw !== undefined && data.arrivalPitch !== undefined
				? { yaw: degreesToRadians(data.arrivalYaw), pitch: degreesToRadians(data.arrivalPitch) }
				: null,
		reverse:
			data.returnYaw !== undefined && data.returnPitch !== undefined
				? { yaw: degreesToRadians(data.returnYaw), pitch: degreesToRadians(data.returnPitch) }
				: null,
		yaw: degreesToRadians(data.yaw),
		pitch: degreesToRadians(data.pitch),
		sortOrder: data.sortOrder,
		isActive: data.isActive,
		translations: {
			id: {
				label: data.labelId,
				title: data.titleId,
				description: data.bodyId,
				externalUrl: data.externalUrl || null
			},
			en: {
				label: data.labelEn,
				title: data.titleEn,
				description: data.bodyEn,
				externalUrl: data.externalUrl || null
			}
		}
	};
}

export const load: PageServerLoad = async ({ params, url }) => {
	if (!z.uuid().safeParse(params.id).success) error(404, 'Scene tidak ditemukan.');
	const scene = await getSceneForAdmin(params.id);

	if (!scene) {
		error(404, 'Scene tidak ditemukan.');
	}

	const [allScenes, points, hotspots] = await Promise.all([
		listScenesForAdmin(),
		listInformation(),
		listAllHotspotsForAdmin()
	]);
	const targets = allScenes.filter((item) => item.id !== scene.id && item.status === 'published');
	const references = hotspots
		.filter(
			(item) =>
				item.type === 'navigation' && targets.some((target) => target.id === item.targetSceneId)
		)
		.map((item) => ({
			id: item.id,
			source:
				item.scene.translations.find((text) => text.locale === 'id')?.title ?? item.scene.slug,
			targetSceneId: item.targetSceneId,
			translations: item.translations
		}));
	const selected = z.uuid().safeParse(url.searchParams.get('hotspot'));

	return {
		scene,
		points,
		references,
		scenes: targets.map((item) => ({
			id: item.id,
			translations: item.translations,
			panorama: item.panoramaAsset
				? {
						src: item.panoramaAsset.originalPath,
						thumbnail: item.panoramaAsset.thumbnailPath,
						width: item.panoramaAsset.width
					}
				: null
		})),
		selectedHotspotId: selected.success ? selected.data : null
	};
};

export const actions: Actions = {
	create: async ({ params, request }) => {
		if (!z.uuid().safeParse(params.id).success) error(404, 'Scene tidak ditemukan.');
		const raw = await readForm(request);
		const result = hotspotFormSchema.safeParse({ ...raw, sceneId: params.id });

		if (!result.success) {
			return fail(400, {
				hotspotId: null,
				errors: collectFieldErrors(result.error),
				values: rawToFormValues(raw)
			});
		}

		try {
			await createHotspot(toHotspotInput(result.data, params.id));
			return redirect(303, `/admin/scenes/${params.id}/hotspots`);
		} catch (cause) {
			if (cause instanceof AppError) {
				return fail(cause.status, {
					hotspotId: null,
					errors: { form: cause.message },
					values: rawToFormValues(raw)
				});
			}

			throw cause;
		}
	},

	update: async ({ params, request }) => {
		if (!z.uuid().safeParse(params.id).success) error(404, 'Scene tidak ditemukan.');
		const raw = await readForm(request);
		const hotspotId = raw.hotspotId;

		if (!z.uuid().safeParse(hotspotId).success) {
			return fail(400, {
				hotspotId: null,
				errors: { form: 'Hotspot tidak ditemukan.' },
				values: rawToFormValues(raw)
			});
		}

		const result = hotspotFormSchema.safeParse({ ...raw, sceneId: params.id });

		if (!result.success) {
			return fail(400, {
				hotspotId,
				errors: collectFieldErrors(result.error),
				values: rawToFormValues(raw)
			});
		}

		try {
			await updateHotspot(hotspotId, toHotspotInput(result.data, params.id));
			return redirect(303, `/admin/scenes/${params.id}/hotspots`);
		} catch (cause) {
			if (cause instanceof AppError) {
				return fail(cause.status, {
					hotspotId,
					errors: { form: cause.message },
					values: rawToFormValues(raw)
				});
			}

			throw cause;
		}
	},

	delete: async ({ locals, params, request }) => {
		requireSuperadmin(locals);
		if (!z.uuid().safeParse(params.id).success) error(404, 'Scene tidak ditemukan.');
		const raw = await readForm(request);
		const hotspotId = raw.hotspotId;

		if (!z.uuid().safeParse(hotspotId).success) {
			return fail(400, {
				hotspotId: null,
				errors: { form: 'Hotspot tidak ditemukan.' },
				values: rawToFormValues(raw)
			});
		}

		try {
			await deleteHotspot(hotspotId, params.id);
			return redirect(303, `/admin/scenes/${params.id}/hotspots`);
		} catch (cause) {
			if (cause instanceof AppError) {
				return fail(cause.status, {
					hotspotId,
					errors: { form: cause.message },
					values: rawToFormValues(raw)
				});
			}

			throw cause;
		}
	}
};
