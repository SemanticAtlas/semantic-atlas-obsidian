import { describe, expect, it } from 'vitest';
import { findInlineTrigger, mergeInlineCandidates } from '../src/views/inline-suggestions-logic';
import { DEFAULT_SETTINGS, migrateSettings } from '../src/settings/schema';

describe('inline suggestions', () => {
	it('finds the trigger and exact replacement range on the current line', () => {
		expect(findInlineTrigger([';;ocean'], 0, 7, ';;')).toEqual({ start: { line: 0, ch: 0 }, end: { line: 0, ch: 7 }, query: 'ocean' });
		expect(findInlineTrigger(['some ::music'], 0, 12, '::')).toEqual({ start: { line: 0, ch: 5 }, end: { line: 0, ch: 12 }, query: 'music' });
	});
	it('does not trigger in frontmatter, code or links', () => {
		for (const lines of [['---', 'title: ;;sea'], ['```', ';;sea'], ['inline `;;sea'], ['inline ``;;sea'], ['[[note|;;sea'], ['[label](;;sea']]) {
			const line = lines.length - 1;
			expect(findInlineTrigger(lines, line, lines[line]!.length, ';;')).toBeNull();
		}
	});
	it('merges candidates without linked notes, duplicates or irrelevant titles', () => {
		const hit = (id: string) => ({ id, score: 0.8, passage: null });
		const result = mergeInlineCandidates([hit('ocean.md'), hit('linked.md')], [hit('ocean.md'), hit('alias.md'), hit('other.md')], 'sea', new Set(['linked.md']), (id) => id === 'ocean.md' || id === 'alias.md', 10);
		expect(result.map((h) => h.id)).toEqual(['ocean.md', 'alias.md', 'other.md']);
	});
	it('defaults and validates inline settings', () => {
		expect(migrateSettings({}).settings.inlineSuggestions).toEqual({ enabled: true, trigger: ';;', limit: 10 });
		expect(migrateSettings({ ...DEFAULT_SETTINGS, inlineSuggestions: { enabled: false, trigger: '::', limit: 5 } }).settings.inlineSuggestions).toEqual({ enabled: false, trigger: '::', limit: 5 });
		expect(migrateSettings({ ...DEFAULT_SETTINGS, inlineSuggestions: { trigger: 'toolong', limit: -1 } }).settings.inlineSuggestions).toEqual({ enabled: true, trigger: ';;', limit: 10 });
	});
});
