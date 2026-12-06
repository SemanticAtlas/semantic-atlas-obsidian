import { describe, expect, it } from 'vitest';
import { passageSubpath } from '../src/views/passage-link';

// Model the normalizers supplied by Obsidian; the adapter also asks Obsidian to resolve the result.
const prepare = (value: string): string => [...value].map((character) => ['#', '|', '[', ']'].includes(character) ? ' ' : character).join('').replace(/\s+/g, ' ').trim();
const normalize = (value: string): string => prepare(value).toLowerCase();

describe('links to passage headings', () => {
	it('links to the unique innermost heading', () => {
		expect(passageSubpath(['Parent', 'Child'], ['Parent', 'Child'], normalize, prepare)).toBe('#Child');
	});
	it('falls back to the note when no unique target can be resolved', () => {
		expect(passageSubpath([], ['Child'], normalize, prepare)).toBe('');
		expect(passageSubpath(['Child'], [], normalize, prepare)).toBe('');
		expect(passageSubpath(['Child'], ['Child', 'Child'], normalize, prepare)).toBe('');
		expect(passageSubpath(['A#B'], ['A#B', 'A B'], normalize, prepare)).toBe('');
	});
	it('uses a link-safe representation for special characters', () => {
		expect(passageSubpath(['A# B | [C]'], ['A# B | [C]'], normalize, prepare)).toBe('#A B C');
	});
});
