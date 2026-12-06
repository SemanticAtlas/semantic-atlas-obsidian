/** Keep graph controls and their legend together so the graph has room in local views. */
export function createRelationsOptions(
	parent: HTMLElement,
	label: string,
	legendLabel: string,
	_local: boolean,
	onToggle: () => void,
): { container: HTMLDetailsElement; toolbar: HTMLElement; legend: HTMLElement } {
	const container = parent.createEl('details', { cls: 'semantic-atlas-relations-controls' });
	container.open = false;
	container.createEl('summary', { text: label });
	const toolbar = container.createDiv({ cls: 'semantic-atlas-toolbar' });
	const legend = container.createDiv({ cls: 'semantic-atlas-relations-legend', attr: { role: 'group', 'aria-label': legendLabel } });
	container.addEventListener('toggle', onToggle);
	return { container, toolbar, legend };
}

/** Restore the default when Obsidian restores a different graph mode. */
export function updateRelationsOptionsDefault(container: HTMLDetailsElement, _local: boolean): void {
	container.open = false;
}

/** Hide the entire table control, or optionally expand it when enabling it. */
export function setRelationsListVisible(container: HTMLDetailsElement, visible: boolean, open?: boolean): void {
	container.hidden = !visible;
	if (open !== undefined) container.open = open;
}

/** Keep the keyboard-accessible link table available without reserving graph space by default. */
export function wrapRelationsList(host: HTMLElement, label: string, open: boolean, onToggle: () => void): HTMLDetailsElement | null {
	const list = host.querySelector<HTMLElement>('.sa-relations-list');
	if (!list?.parentElement) return null;
	const details = list.parentElement.createEl('details', { cls: 'semantic-atlas-relations-list-controls' });
	details.open = open;
	details.createEl('summary', { text: label });
	details.append(list);
	details.addEventListener('toggle', onToggle);
	return details;
}
