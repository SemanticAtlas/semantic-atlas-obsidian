import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import type { AnalysisResult } from '@semanticatlas/core';
import { AnalysisService, type AnalysisDeps } from '../src/analysis/service';
import { DEFAULT_SETTINGS, type AnalysisSettings, type IndexSettings } from '../src/settings/schema';
import { analysisCacheKey, encodeSharedAnalysis } from '../src/analysis/share';

vi.stubGlobal('window', globalThis);

const ids = ['a.md', 'b.md'];
const note = (cluster: number, x: number) => ({
	cluster, stability: 1, role: 'core' as const, participation: 0, withinModuleZ: 0, centrality: 0.5, isolation: 0.1, isolationCentile: 50,
	pagerank: 0.5, betweenness: 0, coreNumber: 1, articulation: false, x, y: x,
});
const result: AnalysisResult = {
	mode: 'meaning', k: 1, hubSkewness: 0, hubCorrection: 'none',
	clusters: [{ id: 4, name: 'Jazz', manual: false, terms: ['jazz'], size: 2, stability: 1, conductance: 0, silhouette: 0.5, members: ids }],
	notes: new Map([['a.md', note(4, 1)], ['b.md', note(4, 2)]]),
	nearDuplicates: [], quality: { modularity: 0.3, silhouette: 0.5, clusterCount: 1, sizes: [2], mergedClusters: 0 },
	similarityCentiles: Float64Array.from({ length: 101 }, (_, i) => i / 100),
	knn: { k: 1, neighbours: Uint32Array.of(1, 0), similarities: Float32Array.of(0.9, 0.9) },
	suggestions: { items: [], evaluation: { status: 'insufficient', links: 0, positives: 0 }, weights: { adamicAdar: 0, tags: 0 } },
};

let vault = 0;
function service(options: { readOnly?: boolean; shared?: Uint8Array | null } = {}) {
	const analysis: AnalysisSettings = structuredClone({ ...DEFAULT_SETTINGS.analysis });
	const index: IndexSettings = structuredClone({ ...DEFAULT_SETTINGS.index });
	const key = `vault-${++vault}`;
	const writeShared = vi.fn(async () => true);
	const deps = {
		index: {
			isReadOnly: () => options.readOnly ?? false,
			contentFingerprint: async (list: readonly string[]) => `fp:${list.join(',')}`,
			dataKey: () => key,
			modelId: () => 'model',
			readShared: async () => options.shared ?? null,
			writeShared,
		},
		settings: () => analysis,
		indexSettings: () => index,
		log: { debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
	} as unknown as AnalysisDeps;
	const s = new AnalysisService(deps) as unknown as { keep(r: AnalysisResult): Promise<void>; reusable(ids: readonly string[]): Promise<AnalysisResult | null>; stop(): void };
	return { s, analysis, index, writeShared };
}

describe('analysis reused at start-up', () => {
	it('keys the kept analysis with the settings that change it', () => {
		const settings = { ...DEFAULT_SETTINGS.analysis };
		const base = analysisCacheKey('fp', settings, true);
		expect(analysisCacheKey('fp', { ...settings }, true)).toBe(base);
		expect(analysisCacheKey('fp2', settings, true)).not.toBe(base);
		expect(analysisCacheKey('fp', { ...settings, resolution: 2 }, true)).not.toBe(base);
		expect(analysisCacheKey('fp', { ...settings, judged: [{ a: 'a.md', b: 'b.md', verdict: 'unrelated' }] }, true)).not.toBe(base);
		expect(analysisCacheKey('fp', settings, false)).not.toBe(base);
		// Names, axes and the date source do not change the computed analysis.
		const other: AnalysisSettings = { ...settings, axes: [{ name: 'x', description: '' }], dateSource: 'created' };
		expect(analysisCacheKey('fp', other, true)).toBe(base);
	});

	it('on a computer, reuses the analysis kept on this device while the notes and settings are the same', async () => {
		const { s, analysis, index, writeShared } = service();
		expect(await s.reusable(ids)).toBeNull();
		await s.keep(result);
		expect(writeShared).toHaveBeenCalledTimes(1);
		const again = await s.reusable(ids);
		expect(again?.clusters.map((c) => c.name)).toEqual(['Jazz']);
		expect([...again!.notes.keys()]).toEqual(ids);
		analysis.resolution = 2;
		expect(await s.reusable(ids)).toBeNull();
		analysis.resolution = DEFAULT_SETTINGS.analysis.resolution;
		index.centring = !index.centring;
		expect(await s.reusable(ids)).toBeNull();
		index.centring = !index.centring;
		expect(await s.reusable(['a.md'])).toBeNull();
		expect(await s.reusable(ids)).not.toBeNull();
		s.stop();
	});

	it('on a phone, still takes the analysis shared by the computer for the same notes', async () => {
		const shared = encodeSharedAnalysis(result, ids, { fingerprint: 'fp:a.md,b.md', createdAt: 1, modelId: 'model' });
		const { s } = service({ readOnly: true, shared });
		expect((await s.reusable(ids))?.clusters[0]!.name).toBe('Jazz');
		s.stop();
	});
});
