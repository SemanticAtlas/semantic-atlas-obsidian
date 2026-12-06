import type { App, HoverParent } from 'obsidian';

/** Resolve a passage only when the heading is unambiguous in the target note. */
export function hoverLinkText(path: string | null, passage: readonly string[] | undefined, headings: readonly string[]): string | null {
	if (!path) return null;
	const heading = passage?.at(-1);
	return heading && !['#', '|', '[', ']'].some((character) => heading.includes(character)) && headings.filter((entry) => entry === heading).length === 1 ? `${path}#${heading}` : path;
}

export function triggerNoteHover(trigger: (name: string, ...args: unknown[]) => void, event: MouseEvent, hoverParent: HoverParent, targetEl: HTMLElement, linktext: string, sourcePath: string): void {
	trigger('hover-link', { event, source: 'semantic-atlas', hoverParent, targetEl, linktext, sourcePath });
}

/** Connect a rendered note result to Obsidian's configurable Page preview. */
export function bindNoteHover(app: App, targetEl: HTMLElement, path: string, passage?: readonly string[]): void {
	const hoverParent: HoverParent = { hoverPopover: null };
	targetEl.addEventListener('mouseover', (event) => {
		const file = app.vault.getFileByPath(path);
		const headings = file && passage?.length ? (app.metadataCache.getFileCache(file)?.headings ?? []).map((item) => item.heading) : [];
		const linktext = hoverLinkText(file?.path ?? null, passage, headings);
		if (linktext) triggerNoteHover(app.workspace.trigger.bind(app.workspace), event, hoverParent, targetEl, linktext, app.workspace.getActiveFile()?.path ?? '');
	});
}
