import { describe, expect, it, vi } from 'vitest';
import { hoverLinkText, triggerNoteHover } from '../src/views/hover-preview';

describe('note hover previews', () => {
	it('uses a unique passage heading and falls back for missing or ambiguous headings', () => {
		expect(hoverLinkText('A.md', undefined, [])).toBe('A.md');
		expect(hoverLinkText('A.md', ['Section'], ['Section'])).toBe('A.md#Section');
		expect(hoverLinkText('A.md', ['Section'], ['Section', 'Section'])).toBe('A.md');
		expect(hoverLinkText(null, ['Section'], ['Section'])).toBeNull();
	});
	it('emits the Obsidian hover event with its complete context', () => {
		const trigger = vi.fn();
		const event = {} as MouseEvent;
		const targetEl = {} as HTMLElement;
		const hoverParent = { hoverPopover: null };
		triggerNoteHover(trigger, event, hoverParent, targetEl, 'A.md#Section', 'source.md');
		expect(trigger).toHaveBeenCalledWith('hover-link', { event, source: 'semantic-atlas', hoverParent, targetEl, linktext: 'A.md#Section', sourcePath: 'source.md' });
	});
});
