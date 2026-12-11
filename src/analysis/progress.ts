import type { Translate } from '../i18n';
import type { AnalysisState } from './service';

/** Steps of an analysis the plugin can report (the engine's own work is one step). */
export type AnalysisStep = 'cache' | 'reading' | 'computing';

function elapsed(ms: number): string {
	const seconds = Math.max(0, Math.floor(ms / 1000));
	return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

/**
 * The status line of an analysis: while it runs, its step (with the notes read so far) and the
 * time elapsed; once done, its size and whether it was computed or taken again unchanged.
 */
export function analysisStatusText(state: AnalysisState, now: number, t: Translate, summary?: { notes: number; clusters: number }): string {
	if (state.phase === 'running') {
		if (!state.step || state.startedAt === undefined) return t('landscape.running');
		const step = state.step === 'reading' && state.total !== undefined
			? t('analysis.step.reading', { done: (state.done ?? 0).toLocaleString('en'), total: state.total.toLocaleString('en') })
			: t(`analysis.step.${state.step}`);
		return `${t('landscape.running')} ${step} · ${elapsed(now - state.startedAt)}`;
	}
	if (summary) {
		return state.reused
			? t('landscape.summaryReused', summary)
			: t('landscape.summary', { ...summary, seconds: (state.ms / 1000).toFixed(1) });
	}
	return '';
}
