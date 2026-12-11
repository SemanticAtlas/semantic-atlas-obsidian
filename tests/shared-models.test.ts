import { describe, expect, it, vi } from 'vitest';
import type { ModelStore } from '@semanticatlas/core';
import { migrateToShared, modelStorageMessage, sharedModelsOf, withSharedModels, type SharedModelFile, type SharedModels, type SharedModelWriter } from '../src/indexing/shared-models';

async function sha(bytes: Uint8Array): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes));
	return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The plugin's own store (IndexedDB), in memory. */
function localStore(): ModelStore & { files: Map<string, { name: string; bytes: Uint8Array }>; chunks: Map<string, Uint8Array> } {
	const files = new Map<string, { name: string; bytes: Uint8Array }>();
	const chunks = new Map<string, Uint8Array>();
	return {
		files,
		chunks,
		load: async (s, i) => chunks.get(`${s}/${i}`) ?? null,
		save: async (s, i, c) => { chunks.set(`${s}/${i}`, c); },
		clear: async (s) => { for (const k of [...chunks.keys()]) if (k.startsWith(`${s}/`)) chunks.delete(k); },
		getFile: async (s) => files.get(s)?.bytes ?? null,
		putFile: async (s, name, bytes) => { files.set(s, { name, bytes }); },
		deleteFile: async (s) => { files.delete(s); },
		listFiles: async () => [...files].map(([s, f]) => ({ sha256: s, name: f.name, size: f.bytes.length })),
		close: () => {},
	};
}

/** The host's shared folder, in memory: like the host, it checks the SHA-256 and size at commit. */
function sharedFolder(options: { maxChunk?: number; failWrite?: string; failRead?: string } = {}): SharedModels & { files: Map<string, { name: string; bytes: Uint8Array }>; appends: number[]; deletes: string[] } {
	const files = new Map<string, { name: string; bytes: Uint8Array }>();
	const appends: number[] = [];
	const deletes: string[] = [];
	const max = options.maxChunk ?? 64 * 1024 * 1024;
	return {
		version: 1,
		files,
		appends,
		deletes,
		list: async (): Promise<SharedModelFile[]> => [...files].map(([s, f]) => ({ sha256: s, name: f.name, size: f.bytes.length })),
		read: async (s, start, end) => {
			if (options.failRead) throw new Error(options.failRead);
			const f = files.get(s);
			if (!f) throw new Error('missing');
			if (end - start > max) throw new Error('bad_request');
			return f.bytes.slice(start, end).buffer;
		},
		write: async (s, name, size): Promise<{ readonly exists: true } | SharedModelWriter> => {
			if (options.failWrite) throw new Error(options.failWrite);
			if (files.get(s)?.bytes.length === size) return { exists: true };
			const parts: Uint8Array[] = [];
			return {
				exists: false,
				append: async (bytes) => {
					const view = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
					if (view.length > max) throw new Error('too_large');
					appends.push(view.length);
					parts.push(view.slice());
				},
				commit: async () => {
					const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
					let o = 0;
					for (const p of parts) { all.set(p, o); o += p.length; }
					if (all.length !== size || (await sha(all)) !== s) throw new Error('mismatch');
					files.set(s, { name, bytes: all });
				},
				abort: async () => { parts.length = 0; },
			};
		},
		delete: async (s) => { deletes.push(s); files.delete(s); },
	};
}

const bytes = (n: number, seed = 1): Uint8Array => Uint8Array.from({ length: n }, (_, i) => (i * 31 + seed) % 251);

describe('shared model folder of the host application', () => {
	it('is used only when the host offers version 1 of the API', () => {
		expect(sharedModelsOf({})).toBeNull();
		expect(sharedModelsOf({ semanticAtlasHost: {} })).toBeNull();
		expect(sharedModelsOf({ semanticAtlasHost: { sharedModels: { ...sharedFolder(), version: 2 } } })).toBeNull();
		expect(sharedModelsOf({ semanticAtlasHost: { sharedModels: { version: 1, list: () => {} } } })).toBeNull();
		const folder = sharedFolder();
		expect(sharedModelsOf({ semanticAtlasHost: { sharedModels: folder } })).toBe(folder);
	});

	it('reads a shared file in chunks into one array, and lists shared and own files once', async () => {
		const local = localStore();
		const folder = sharedFolder({ maxChunk: 4 });
		const data = bytes(10);
		const s = await sha(data);
		folder.files.set(s, { name: 'model.gguf', bytes: data });
		const own = bytes(3, 7);
		await local.putFile(await sha(own), 'tokenizer.json', own);
		await local.putFile(s, 'model.gguf', data);
		const store = withSharedModels(local, folder, { chunk: 4 });
		expect(Array.from((await store.getFile(s))!)).toEqual(Array.from(data));
		const listed = await store.listFiles();
		expect(listed.map((f) => f.sha256).sort()).toEqual([s, await sha(own)].sort());
		expect(Array.from((await store.getFile(await sha(own)))!)).toEqual(Array.from(own));
		expect(await store.getFile('0'.repeat(64))).toBeNull();
	});

	it('falls back to its own copy when the shared file cannot be read', async () => {
		const local = localStore();
		const data = bytes(8);
		const s = await sha(data);
		await local.putFile(s, 'model.gguf', data);
		const folder = sharedFolder({ failRead: 'mismatch' });
		folder.files.set(s, { name: 'model.gguf', bytes: data });
		const warn = vi.fn();
		const store = withSharedModels(local, folder, { log: { warn } });
		expect(Array.from((await store.getFile(s))!)).toEqual(Array.from(data));
		expect(warn).toHaveBeenCalled();
	});

	it('writes a downloaded file to the shared folder in chunks, not to its own store', async () => {
		const local = localStore();
		const folder = sharedFolder({ maxChunk: 4 });
		const data = bytes(10);
		const s = await sha(data);
		const store = withSharedModels(local, folder, { chunk: 4 });
		await store.putFile(s, 'model.gguf', data);
		expect(folder.appends).toEqual([4, 4, 2]);
		expect(folder.files.has(s)).toBe(true);
		expect(local.files.has(s)).toBe(false);
		// Already complete: nothing is sent again.
		await store.putFile(s, 'model.gguf', data);
		expect(folder.appends).toEqual([4, 4, 2]);
	});

	it('keeps the file in its own store when the shared folder refuses it', async () => {
		for (const failure of ['unwritable', 'busy', 'unavailable', 'denied']) {
			const local = localStore();
			const data = bytes(6);
			const s = await sha(data);
			const store = withSharedModels(local, sharedFolder({ failWrite: failure }), { log: { warn: () => {} } });
			await store.putFile(s, 'model.gguf', data);
			expect(local.files.has(s), failure).toBe(true);
		}
		// Bytes that do not match their SHA-256 are refused at commit: kept locally (the download checked them already).
		const local = localStore();
		const store = withSharedModels(local, sharedFolder(), { log: { warn: () => {} } });
		await store.putFile('f'.repeat(64), 'model.gguf', bytes(6));
		expect(local.files.has('f'.repeat(64))).toBe(true);
	});

	it('never deletes a shared file: deleting removes only its own copy', async () => {
		const local = localStore();
		const folder = sharedFolder();
		const data = bytes(5);
		const s = await sha(data);
		folder.files.set(s, { name: 'model.gguf', bytes: data });
		await local.putFile(s, 'model.gguf', data);
		const store = withSharedModels(local, folder);
		await store.deleteFile(s);
		expect(local.files.has(s)).toBe(false);
		expect(folder.files.has(s)).toBe(true);
		expect(folder.deletes).toEqual([]);
	});

	it('keeps the ranges of an interrupted download in its own store', async () => {
		const local = localStore();
		const store = withSharedModels(local, sharedFolder());
		await store.save('a'.repeat(64), 0, bytes(3));
		expect(local.chunks.size).toBe(1);
		expect(await store.load('a'.repeat(64), 0)).toEqual(bytes(3));
		await store.clear('a'.repeat(64));
		expect(local.chunks.size).toBe(0);
	});

	it('moves its own files to the shared folder, deleting each copy only once the folder lists it', async () => {
		const local = localStore();
		const folder = sharedFolder({ maxChunk: 4 });
		const a = bytes(9, 2);
		const b = bytes(4, 3);
		await local.putFile(await sha(a), 'model.gguf', a);
		await local.putFile(await sha(b), 'tokenizer.json', b);
		const moved = await migrateToShared(local, folder, { chunk: 4 });
		expect(moved).toBe(2);
		expect(local.files.size).toBe(0);
		expect(folder.files.size).toBe(2);
		// A refusal keeps the own copy.
		const kept = localStore();
		await kept.putFile(await sha(a), 'model.gguf', a);
		expect(await migrateToShared(kept, sharedFolder({ failWrite: 'unwritable' }), { log: { warn: () => {} } })).toBe(0);
		expect(kept.files.size).toBe(1);
	});

	it('tells where a downloaded model is kept: this device, or the shared folder (with its path when the host gives it)', () => {
		expect(modelStorageMessage(null)).toEqual({ key: 'model.storage' });
		expect(modelStorageMessage({ ...sharedFolder(), folder: '/Users/me/.cache/semantic-atlas/models' })).toEqual({ key: 'model.storageSharedFolder', folder: '/Users/me/.cache/semantic-atlas/models' });
		expect(modelStorageMessage(sharedFolder())).toEqual({ key: 'model.storageShared' });
		expect(modelStorageMessage({ ...sharedFolder(), folder: '  ' })).toEqual({ key: 'model.storageShared' });
	});
});
