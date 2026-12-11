import type { IndexPhase } from '../indexing/service';

const BUILDING: readonly IndexPhase[] = ['downloading', 'loading', 'scanning', 'indexing', 'paused'];
const MISSING: readonly IndexPhase[] = ['off', 'no-model', 'error'];

/**
 * What the landscape and the explorer say before an analysis is there: the index is being built
 * (no set-up button), or there is none to build on (set-up button), or nothing.
 */
export function indexNotice(phase: IndexPhase, hasResult: boolean): 'indexing' | 'notReady' | null {
	if (hasResult) return null;
	if (BUILDING.includes(phase)) return 'indexing';
	if (MISSING.includes(phase)) return 'notReady';
	return null;
}
