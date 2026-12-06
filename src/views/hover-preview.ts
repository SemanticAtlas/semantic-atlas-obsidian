import type { App, HoverParent } from 'obsidian';
import { passageSubpathForFile } from './passage-link-obsidian';

/** Construct the link only while the target note still exists. */
export function hoverLinkText(path: string | null, subpath: string): string | null {
	return path ? path + subpath : null;
}

export function triggerNoteHover(trigger: (name: string, ...args: unknown[]) => void, event: MouseEvent, hoverParent: HoverParent, targetEl: HTMLElement, linktext: string, sourcePath: string): void {
	trigger('hover-link', { event, source: 'semantic-atlas', hoverParent, targetEl, linktext, sourcePath });
}

/** Connect a rendered note result to Obsidian's configurable Page preview. */
export function bindNoteHover(app: App, targetEl: HTMLElement, path: string, passage?: readonly string[]): void {
	const hoverParent: HoverParent = { hoverPopover: null };
	targetEl.addEventListener('mouseover', (event) => {
		const file = app.vault.getFileByPath(path);
		const linktext = hoverLinkText(file?.path ?? null, file ? passageSubpathForFile(app, file, passage) : '');
		if (linktext) triggerNoteHover(app.workspace.trigger.bind(app.workspace), event, hoverParent, targetEl, linktext, app.workspace.getActiveFile()?.path ?? '');
	});
}
