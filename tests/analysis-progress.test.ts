import { describe, expect, it, vi } from 'vitest';
import { createTranslator } from '../src/i18n';
import { analysisStatusText } from '../src/analysis/progress';
import { collectAnalysisDocuments } from '../src/analysis/document-collection';

const t = createTranslator('en');
const fr = createTranslator('fr');

describe('progress of the analysis', () => {
	it('names the step, counts the notes read and gives the elapsed time', () => {
		const running = { phase: 'running' as const, message: '', ms: 0, at: 0, startedAt: 10_000 };
		expect(analysisStatusText({ ...running, step: 'cache' }, 12_400, t)).toBe(`${t('landscape.running')} ${t('analysis.step.cache')} · 2 s`);
		expect(analysisStatusText({ ...running, step: 'reading', done: 3200, total: 13788 }, 22_000, t)).toBe(`${t('landscape.running')} ${t('analysis.step.reading', { done: (3200).toLocaleString('en'), total: (13788).toLocaleString('en') })} · 12 s`);
		expect(analysisStatusText({ ...running, step: 'computing' }, 75_000, t)).toBe(`${t('landscape.running')} ${t('analysis.step.computing')} · 1 min 5 s`);
		expect(analysisStatusText({ ...running }, 10_000, t)).toBe(t('landscape.running'));
	});

	it('says whether the analysis shown was computed or taken again unchanged', () => {
		const done = { phase: 'ready' as const, message: '', ms: 18_300, at: 1 };
		expect(analysisStatusText(done, 0, fr, { notes: 13788, clusters: 29 })).toBe(fr('landscape.summary', { notes: 13788, clusters: 29, seconds: '18.3' }));
		expect(analysisStatusText({ ...done, ms: 2, reused: true }, 0, fr, { notes: 13788, clusters: 29 })).toBe(fr('landscape.summaryReused', { notes: 13788, clusters: 29 }));
	});
});

describe('reading the notes for the analysis', () => {
	it('reports how many notes are read, now and then and at the end', async () => {
		const ids = Array.from({ length: 450 }, (_, i) => `${i}.md`);
		const progress = vi.fn();
		await collectAnalysisDocuments(ids, async (id) => ({ title: id, content: 'Some words here.', cache: null, tags: [] }), 1000, progress);
		const counts = progress.mock.calls.map((c) => c[0] as number);
		expect(counts.at(-1)).toBe(450);
		expect(counts.length).toBeGreaterThanOrEqual(2);
		expect(counts.every((n, i) => i === 0 || n > counts[i - 1]!)).toBe(true);
	});
});
