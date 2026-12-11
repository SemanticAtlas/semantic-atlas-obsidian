/**
 * Model files shared with the other applications of the device, when the host application offers
 * a shared model folder (`window.semanticAtlasHost.sharedModels`, version 1) and the user allowed it.
 * The plugin never touches the disk itself: the host reads and writes the folder, names each file
 * by its SHA-256 and accepts a file only once its bytes match it. Elsewhere (Obsidian), nothing
 * changes: the model files stay in this device's IndexedDB.
 *
 * - Downloaded or imported files go to the shared folder; the plugin's own store keeps them only
 *   if the folder refuses them. Ranges of an interrupted download stay in the own store.
 * - A file is read from the shared folder, else from the own store.
 * - Deleting removes only the own copy: a shared file may serve other applications, and the host
 *   lets the user delete it.
 */
import type { ModelStore } from '@semanticatlas/core';

export interface SharedModelFile {
	sha256: string;
	name: string;
	size: number;
}

export interface SharedModelWriter {
	readonly exists: false;
	/** The next bytes, in order, 64 MiB at most per call. */
	append(bytes: ArrayBuffer | ArrayBufferView): Promise<void>;
	/** Rejects with `mismatch` when the bytes do not match the SHA-256 or the size. */
	commit(): Promise<void>;
	abort(): Promise<void>;
}

export interface SharedModels {
	readonly version: 1;
	/** Absolute path of the folder, when the host tells it (shown to the user). */
	readonly folder?: string;
	list(): Promise<SharedModelFile[]>;
	/** Bytes `start..end` (fewer past the end), 64 MiB at most per call; the buffer is transferred. */
	read(sha256: string, start: number, end: number): Promise<ArrayBuffer>;
	/** `{exists: true}` when the file is already complete. */
	write(sha256: string, name: string, size: number): Promise<{ readonly exists: true } | SharedModelWriter>;
	/** Asks the user first: a file may serve other applications. Not used by the plugin. */
	delete(sha256: string): Promise<void>;
}

/** Which text says where a downloaded model is kept (`folder`: the shared folder's path). */
export function modelStorageMessage(shared: SharedModels | null): { key: 'model.storage' | 'model.storageShared' } | { key: 'model.storageSharedFolder'; folder: string } {
	if (!shared) return { key: 'model.storage' };
	const folder = typeof shared.folder === 'string' ? shared.folder.trim() : '';
	return folder ? { key: 'model.storageSharedFolder', folder } : { key: 'model.storageShared' };
}

/** The host's limit per read or append call. */
export const SHARED_CHUNK = 64 * 1024 * 1024;

export interface SharedOptions {
	/** Bytes per read or append call (tests use small ones). */
	chunk?: number;
	log?: { warn(message: string): void };
}

/**
 * The shared model folder offered by the host application (`scope`: the window), or null. A host
 * offers it as `semanticAtlasHost.sharedModels` (this contract, version 1) on the plugin's window.
 */
export function sharedModelsOf(scope: unknown): SharedModels | null {
	const shared = (scope as { semanticAtlasHost?: { sharedModels?: unknown } } | null)?.semanticAtlasHost?.sharedModels as Partial<SharedModels> | undefined;
	if (!shared || shared.version !== 1) return null;
	for (const name of ['list', 'read', 'write'] as const) if (typeof shared[name] !== 'function') return null;
	return shared as SharedModels;
}

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Reads a whole shared file into one array, chunk by chunk. */
async function readShared(shared: SharedModels, file: SharedModelFile, chunk: number): Promise<Uint8Array> {
	const out = new Uint8Array(file.size);
	for (let start = 0; start < file.size; start += chunk) {
		const end = Math.min(file.size, start + chunk);
		const part = new Uint8Array(await shared.read(file.sha256, start, end));
		if (part.length !== end - start) throw new Error('unreadable');
		out.set(part, start);
	}
	return out;
}

/** Writes a file to the shared folder; true once it is there. */
async function writeShared(shared: SharedModels, sha256: string, name: string, bytes: Uint8Array, chunk: number): Promise<void> {
	const writer = await shared.write(sha256, name, bytes.length);
	if (writer.exists) return;
	try {
		for (let start = 0; start < bytes.length; start += chunk) await writer.append(bytes.subarray(start, Math.min(bytes.length, start + chunk)));
		await writer.commit();
	} catch (error) {
		await writer.abort().catch(() => {});
		throw error;
	}
}

/** The model store of the plugin, backed by the shared folder of the host application. */
export function withSharedModels(local: ModelStore, shared: SharedModels, options: SharedOptions = {}): ModelStore {
	const chunk = options.chunk ?? SHARED_CHUNK;
	const warn = (message: string): void => options.log?.warn(message);
	return {
		load: (sha256, index) => local.load(sha256, index),
		save: (sha256, index, bytes) => local.save(sha256, index, bytes),
		clear: (sha256) => local.clear(sha256),
		async getFile(sha256) {
			const file = (await shared.list().catch(() => [])).find((f) => f.sha256 === sha256);
			if (file) {
				try {
					return await readShared(shared, file, chunk);
				} catch (error) {
					warn(`shared model folder: ${file.name} not read (${reason(error)}), using this device's copy`);
				}
			}
			return local.getFile(sha256);
		},
		async putFile(sha256, name, bytes) {
			try {
				await writeShared(shared, sha256, name, bytes, chunk);
				return;
			} catch (error) {
				warn(`shared model folder: ${name} not written (${reason(error)}), kept on this device`);
			}
			await local.putFile(sha256, name, bytes);
		},
		// Only the own copy: a shared file may serve other applications.
		deleteFile: (sha256) => local.deleteFile(sha256),
		async listFiles() {
			const files = new Map<string, SharedModelFile>();
			for (const f of await local.listFiles()) files.set(f.sha256, f);
			for (const f of await shared.list().catch(() => [])) files.set(f.sha256, { sha256: f.sha256, name: f.name, size: f.size });
			return [...files.values()];
		},
		close: () => local.close(),
	};
}

/**
 * Moves the model files of the own store to the shared folder. Each own copy is deleted only once
 * the folder lists the file; a refusal keeps it. Returns the number of files moved.
 */
export async function migrateToShared(local: ModelStore, shared: SharedModels, options: SharedOptions = {}): Promise<number> {
	const chunk = options.chunk ?? SHARED_CHUNK;
	let moved = 0;
	for (const file of await local.listFiles()) {
		try {
			const bytes = await local.getFile(file.sha256);
			if (!bytes) continue;
			await writeShared(shared, file.sha256, file.name, bytes, chunk);
			if (!(await shared.list()).some((f) => f.sha256 === file.sha256 && f.size === file.size)) continue;
			await local.deleteFile(file.sha256);
			moved++;
		} catch (error) {
			options.log?.warn(`shared model folder: ${file.name} not moved (${reason(error)}), kept on this device`);
		}
	}
	return moved;
}
