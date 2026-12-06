import { describe, expect, it } from 'vitest';
import { RelatedDisclosure, readRelatedVisibility } from '../src/views/related-disclosure';

describe('related note display', () => {
	it('hides the full-note control by default and restores explicit choices', () => {
		expect(readRelatedVisibility(undefined)).toBe(false);
		expect(readRelatedVisibility(true)).toBe(true);
		expect(readRelatedVisibility(false)).toBe(false);
		expect(readRelatedVisibility('true')).toBe(false);
	});
	it('toggles individual results and replaces overrides when expanding or collapsing all', () => {
		const state = new RelatedDisclosure();
		expect(state.isOpen('a.md')).toBe(true);
		state.toggle('a.md');
		expect(state.isOpen('a.md')).toBe(false);
		expect(state.isOpen('b.md')).toBe(true);
		state.setAll(false);
		expect(state.isOpen('a.md')).toBe(false);
		expect(state.isOpen('b.md')).toBe(false);
		state.toggle('a.md');
		expect(state.isOpen('a.md')).toBe(true);
		state.setAll(true);
		expect(state.isOpen('a.md')).toBe(true);
		expect(state.isOpen('new.md')).toBe(true);
	});
	it('can separately remember whether full-note disclosures are open', () => {
		const contents = new RelatedDisclosure(false);
		expect(contents.isOpen('a.md')).toBe(false);
		contents.set('a.md', true);
		expect(contents.isOpen('a.md')).toBe(true);
		contents.setAll(false);
		expect(contents.isOpen('a.md')).toBe(false);
		contents.setAll(true);
		expect(contents.isOpen('new.md')).toBe(true);
	});
});
