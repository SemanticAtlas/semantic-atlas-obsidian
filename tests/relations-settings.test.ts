import { describe, expect, it } from 'vitest';
import { DEFAULT_NODE_SCALE, NODE_SCALE_LIMITS, readNodeScale, readRelationsDisplay, readShowRelationsList } from '../src/views/relations-settings';

describe('node size of the link graph', () => {
	it('keeps a scale between the limits, on their steps, and 1 by default', () => {
		expect(DEFAULT_NODE_SCALE).toBe(1);
		expect(NODE_SCALE_LIMITS).toEqual({ min: 0.25, max: 4, step: 0.25 });
		expect(readNodeScale(2)).toBe(2);
		expect(readNodeScale(1.3)).toBe(1.25);
		expect(readNodeScale(10)).toBe(4);
		expect(readNodeScale(0)).toBe(0.25);
		expect(readNodeScale('big')).toBe(1);
		expect(readNodeScale(undefined)).toBe(1);
		expect(readNodeScale(Number.NaN)).toBe(1);
	});
});

describe('link graph display', () => {
	it('hides the local link table by default while preserving explicit settings', () => {
		expect(readShowRelationsList(undefined, true)).toBe(false);
		expect(readShowRelationsList(undefined, false)).toBe(true);
		expect(readShowRelationsList(true, true)).toBe(true);
		expect(readShowRelationsList(false, false)).toBe(false);
	});
	it('defaults to selective labels and validates saved display settings', () => {
		expect(readRelationsDisplay(undefined)).toEqual({ showAllLabels: false, showArrows: true, linkWidth: 1, labelFade: 0 });
		expect(readRelationsDisplay({ showAllLabels: true, showArrows: false, linkWidth: 10, labelFade: 7 })).toEqual({ showAllLabels: true, showArrows: false, linkWidth: 4, labelFade: 4 });
		expect(readRelationsDisplay({ showAllLabels: 'yes', showArrows: null, linkWidth: NaN })).toEqual({ showAllLabels: false, showArrows: true, linkWidth: 1, labelFade: 0 });
	});
});
