import { describe, expect, it } from 'vitest';
import { indexNotice } from '../src/views/index-notice';

describe('notice of the landscape and the explorer before an analysis', () => {
	it('says that the index is being built, without offering to set it up, while it is downloaded, loaded or indexed', () => {
		for (const phase of ['downloading', 'loading', 'scanning', 'indexing', 'paused'] as const) expect(indexNotice(phase, false), phase).toBe('indexing');
	});

	it('offers to set up the index only when there is none or it failed', () => {
		for (const phase of ['off', 'no-model', 'error'] as const) expect(indexNotice(phase, false), phase).toBe('notReady');
	});

	it('says nothing once an analysis is there, or when the index is ready', () => {
		expect(indexNotice('indexing', true)).toBeNull();
		expect(indexNotice('off', true)).toBeNull();
		expect(indexNotice('ready', false)).toBeNull();
		expect(indexNotice('snapshot', false)).toBeNull();
	});
});
