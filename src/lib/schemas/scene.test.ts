import { describe, expect, it } from 'vitest';
import { sceneBulkPublishSchema, hotspotFormSchema, informationSchema } from './scene.ts';

const sceneId = 'c0000000-0000-4000-8000-000000000001';
const otherSceneId = 'c0000000-0000-4000-8000-000000000002';

describe('sceneBulkPublishSchema', () => {
	it('accepts one or more scene IDs', () => {
		expect(sceneBulkPublishSchema.safeParse({ sceneIds: [sceneId] }).success).toBe(true);
		expect(sceneBulkPublishSchema.safeParse({ sceneIds: [sceneId, otherSceneId] }).success).toBe(
			true
		);
	});

	it('rejects an empty selection', () => {
		const result = sceneBulkPublishSchema.safeParse({ sceneIds: [] });

		expect(result.success).toBe(false);
		if (!result.success) {
			expect(result.error.issues[0]?.message).toBe('Pilih minimal satu scene.');
		}
	});

	it('rejects invalid scene IDs', () => {
		expect(sceneBulkPublishSchema.safeParse({ sceneIds: ['not-a-uuid'] }).success).toBe(false);
	});
});

describe('shared hotspot forms', () => {
	const navigation = {
		sceneId,
		type: 'navigation',
		targetSceneId: otherSceneId,
		yaw: '0',
		pitch: '0',
		sortOrder: '0',
		labelId: 'Pintu',
		labelEn: 'Gate',
		titleId: 'Pintu',
		titleEn: 'Gate',
		bodyId: 'Kembali',
		bodyEn: 'Return'
	};
	it('accepts zero coordinates and boundary angles for both positions', () => {
		const result = hotspotFormSchema.parse({
			...navigation,
			createReturn: 'on',
			returnYaw: '180',
			returnPitch: '-90',
			customArrival: 'on',
			arrivalYaw: '0',
			arrivalPitch: '0'
		});
		expect(result.returnPitch).toBe(-90);
		expect(result.arrivalYaw).toBe(0);
	});
	it.each([
		{ createReturn: 'on', returnYaw: 0 },
		{ customArrival: 'on', arrivalYaw: 0, arrivalPitch: '' },
		{ returnYaw: '50', returnPitch: '20' },
		{ customArrival: 'on', arrivalYaw: 181, arrivalPitch: 0 },
		{ informationPointId: otherSceneId }
	])('rejects inconsistent navigation data %j', (fields) => {
		expect(hotspotFormSchema.safeParse({ ...navigation, ...fields }).success).toBe(false);
	});
	it('requires bilingual shared content', () => {
		expect(informationSchema.safeParse(navigation).success).toBe(true);
		expect(informationSchema.safeParse({ ...navigation, bodyEn: ' ' }).success).toBe(false);
	});
});
