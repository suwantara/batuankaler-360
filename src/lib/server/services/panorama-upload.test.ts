import { beforeEach, expect, it, vi } from 'vitest';
import { replacePanorama } from './panorama-upload.ts';

const { save, remove, replace } = vi.hoisted(() => ({
	save: vi.fn(),
	remove: vi.fn(),
	replace: vi.fn()
}));
vi.mock('#lib/server/storage/index.ts', () => ({
	savePanoramaImage: save,
	deletePanoramaFile: remove
}));
vi.mock('#lib/server/services/panorama.ts', () => ({
	requirePanoramaAsset: async (id: string) => ({ id, thumbnailPath: 'existing.jpg' }),
	replacePanoramaFiles: replace
}));

const file = new File(['image'], 'clean.jpg', { type: 'image/jpeg' });
const input = { id: 'b0000000-0000-4000-8000-000000000001', original: file, preview: file };

beforeEach(() => {
	vi.resetAllMocks();
	save.mockImplementation(async (_file: File, kind: string) => ({
		publicPath: kind + '.jpg',
		width: 4096,
		height: 2048,
		mimeType: 'image/jpeg'
	}));
});

it('reuses the asset and keeps the chosen thumbnail', async () => {
	await replacePanorama({ ...input, mode: 'keep' });
	expect(replace).toHaveBeenCalledWith(
		expect.objectContaining({ id: input.id }),
		expect.objectContaining({
			originalPath: 'original.jpg',
			previewPath: 'preview.jpg',
			thumbnailPath: 'existing.jpg',
			width: 4096,
			height: 2048
		})
	);
	expect(remove).not.toHaveBeenCalled();
});

it('does not change the asset if the preview fails to save', async () => {
	save.mockResolvedValueOnce({ publicPath: 'new.jpg' }).mockRejectedValueOnce(new Error('preview'));
	await expect(replacePanorama({ ...input, mode: 'keep' })).rejects.toThrow('preview');
	expect(replace).not.toHaveBeenCalled();
	expect(remove.mock.calls).toEqual([['new.jpg']]);
});

it('removes only the new files if the database update fails', async () => {
	replace.mockRejectedValueOnce(new Error('conflict'));
	await expect(replacePanorama({ ...input, mode: 'regenerate', thumbnail: file })).rejects.toThrow(
		'conflict'
	);
	expect(remove.mock.calls).toEqual([['original.jpg'], ['thumbnail.jpg'], ['preview.jpg']]);
});
