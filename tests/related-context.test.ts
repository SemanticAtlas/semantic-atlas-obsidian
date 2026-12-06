import { describe, expect, it } from 'vitest';
import { relatedLinkKinds, relatedBeginning } from '../src/views/related-context';

describe('related note context', () => {
	it('distinguishes semantic similarity from explicit link directions, including both directions', () => {
		const links = { 'source.md': { 'out.md': 1, 'both.md': 2 }, 'in.md': { 'source.md': 1 }, 'both.md': { 'source.md': 1 } };
		expect(relatedLinkKinds(links, 'source.md', 'none.md')).toEqual(['semantic']);
		expect(relatedLinkKinds(links, 'source.md', 'out.md')).toEqual(['semantic', 'outgoing']);
		expect(relatedLinkKinds(links, 'source.md', 'in.md')).toEqual(['semantic', 'incoming']);
		expect(relatedLinkKinds(links, 'source.md', 'both.md')).toEqual(['semantic', 'incoming', 'outgoing']);
	});
	it('returns a bounded beginning without exposing YAML frontmatter', () => {
		expect(relatedBeginning('---\ntags: [demo]\n---\n\n# Title\nBody', 100)).toBe('# Title\nBody');
		expect(relatedBeginning('---\r\ntype: note\r\n---\r\nHello world', 5)).toBe('Hello…');
		expect(relatedBeginning('---\n---\nHello', 100)).toBe('Hello');
		expect(relatedBeginning('abcd😀rest', 5)).toBe('abcd…');
		expect(relatedBeginning('  \n', 100)).toBe('');
	});
});
