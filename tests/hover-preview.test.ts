import { describe, expect, it, vi } from 'vitest';
import { bindNoteHover, hoverLinkText, triggerNoteHover } from '../src/views/hover-preview';

describe('note hover previews', () => {
	it('handles a section and a deleted note', () => {
		expect(hoverLinkText('A.md', '')).toBe('A.md');
		expect(hoverLinkText('A.md', '#Section')).toBe('A.md#Section');
		expect(hoverLinkText(null, '#Section')).toBeNull();
	});
	it('triggers the hover event from a rendered note result', () => {
		const trigger = vi.fn();
		const listeners: Record<string, (event: MouseEvent) => void> = {};
		const targetEl = { addEventListener: (name: string, callback: (event: MouseEvent) => void) => { listeners[name] = callback; } } as unknown as HTMLElement;
		const app = { vault: { getFileByPath: () => ({ path: 'target.md' }) }, workspace: { trigger, getActiveFile: () => ({ path: 'source.md' }) } };
		bindNoteHover(app as never, targetEl, 'target.md');
		const event = {} as MouseEvent;
		listeners.mouseover!(event);
		expect(trigger).toHaveBeenCalledWith('hover-link', expect.objectContaining({ event, source: 'semantic-atlas', targetEl, linktext: 'target.md', sourcePath: 'source.md', hoverParent: { hoverPopover: null } }));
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
