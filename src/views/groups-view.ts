/**
 * The cluster cards of the landscape's Groups tab, laid out like the related-notes view: a
 * chevron to collapse each card, small gauges with their value, the note title (hover preview,
 * click to open), and the actions at the end of each row. An optional preview shows the beginning
 * of a note when its row is expanded.
 */
import { colourOf, type ClusterInfo, type Role } from '@semanticatlas/core';
import { setIcon } from 'obsidian';
import type { Translate } from '../i18n';
import { RelatedDisclosure } from './related-disclosure';

export interface GroupsHost {
	t: Translate;
	/** Display name of a note. */
	title(id: string): string;
	/** A link to the note (hover preview, click to open), added to `parent`. */
	noteLink(parent: HTMLElement, id: string): HTMLElement;
	/** Cosine similarity to the cluster centroid, −1 to 1 (NaN: unavailable). */
	centrality(id: string): number;
	role(id: string): Role | undefined;
	/** Beginning of the note (null: unreadable). */
	beginning(id: string): Promise<string | null>;
	rename(head: HTMLElement, title: HTMLElement, cluster: ClusterInfo): void;
	showOnMap(id: string): void;
	/** Turns the note preview on or off (saved with the view, the tab is drawn again). */
	setPreview(on: boolean): void;
}

/** What is expanded, kept by the view across redraws; `refresh` updates the rendered rows. */
export interface GroupsUi {
	preview: boolean;
	cards: RelatedDisclosure;
	members: RelatedDisclosure;
	refresh: (() => void)[];
}

export function newGroupsUi(preview: boolean): GroupsUi {
	return { preview, cards: new RelatedDisclosure(true), members: new RelatedDisclosure(false), refresh: [] };
}

const ROLE_ICONS: Record<Role, string> = { core: 'target', connector: 'git-fork', peripheral: 'circle-dashed' };

/** `0.71`, `−0.20`: two decimals and a true minus sign. */
export function formatGauge(value: number): string {
	return `${value < 0 ? '−' : ''}${Math.abs(value).toFixed(2)}`;
}

/** A small gauge and its value (the related-notes score style), or only the text when unavailable. */
export function renderCompactGauge(parent: HTMLElement, value: number, min: number, max: number, label: string, text: string): void {
	const meta = parent.createDiv({ cls: 'semantic-atlas-related-meta' });
	if (Number.isFinite(value)) {
		const meter = meta.createEl('meter', { cls: 'semantic-atlas-score', attr: { min: String(min), max: String(max), value: String(value), 'aria-label': label } });
		meter.setAttribute('title', label);
	}
	meta.createSpan({ text });
}

function chevron(button: HTMLElement, open: boolean, label: string): void {
	button.empty();
	setIcon(button, open ? 'chevron-down' : 'chevron-right');
	button.setAttribute('aria-label', label);
	button.setAttribute('title', label);
	button.setAttribute('aria-expanded', String(open));
}

export function renderGroupsToolbar(bar: HTMLElement, host: GroupsHost, ui: GroupsUi): void {
	const { t } = host;
	const label = bar.createEl('label', { cls: 'semantic-atlas-toggle' });
	const box = label.createEl('input', { type: 'checkbox' });
	box.checked = ui.preview;
	label.appendText(` ${t('related.showBeginning')}`);
	box.addEventListener('change', () => host.setPreview(box.checked));
	for (const [open, icon, key] of [[false, 'chevrons-down-up', 'clusters.collapseAll'], [true, 'chevrons-up-down', 'clusters.expandAll']] as const) {
		const text = t(key);
		const button = bar.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': text, title: text } });
		setIcon(button, icon);
		button.addEventListener('click', () => {
			ui.cards.setAll(open);
			ui.members.setAll(open && ui.preview);
			for (const refresh of ui.refresh) refresh();
		});
	}
}

function renderMember(parent: HTMLElement, id: string, host: GroupsHost, ui: GroupsUi): void {
	const { t } = host;
	const name = host.title(id);
	const item = parent.createEl('li', { cls: 'semantic-atlas-related-item' });
	item.dataset.groupMember = id;
	const row = item.createDiv({ cls: 'semantic-atlas-related-row' });
	const toggle = ui.preview ? row.createEl('button', { cls: 'clickable-icon' }) : null;
	if (toggle) toggle.dataset.memberToggle = id;
	const titleAndScore = row.createDiv({ cls: 'semantic-atlas-related-title-score' });
	const link = host.noteLink(titleAndScore, id);
	link.addClass('semantic-atlas-related-title');
	const centrality = host.centrality(id);
	renderCompactGauge(titleAndScore, centrality, -1, 1, t('clusters.centrality', { note: name }), Number.isFinite(centrality) ? formatGauge(centrality) : t('visual.unavailable'));
	const role = host.role(id);
	if (role) {
		const kinds = row.createSpan({ cls: 'semantic-atlas-related-kinds' });
		const icon = kinds.createSpan({ attr: { role: 'img', 'aria-label': t(`role.${role}`), title: t(`role.${role}`) } });
		setIcon(icon, ROLE_ICONS[role]);
	}
	const mapLabel = t('clusters.showOnMap', { note: name });
	const map = row.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': mapLabel, title: mapLabel } });
	setIcon(map, 'map-pin');
	map.addEventListener('click', () => host.showOnMap(id));
	if (!toggle) return;
	const body = item.createDiv({ cls: 'semantic-atlas-related-result' });
	let loaded = false;
	const refresh = (): void => {
		const open = ui.members.isOpen(id);
		body.hidden = !open;
		chevron(toggle, open, t(open ? 'clusters.noteCollapse' : 'clusters.noteExpand', { note: name }));
		if (!open || loaded) return;
		loaded = true;
		void host.beginning(id).then((text) => {
			const preview = body.createDiv({ cls: 'semantic-atlas-related-beginning' });
			preview.createDiv({ cls: 'semantic-atlas-hint', text: t('related.beginning') });
			preview.createDiv({ text: text === null ? t('related.contentError') : text || t('related.emptyBeginning') });
		});
	};
	toggle.addEventListener('click', () => { ui.members.toggle(id); refresh(); });
	ui.refresh.push(refresh);
	refresh();
}

export function renderClusterCard(
	list: HTMLElement,
	c: ClusterInfo,
	info: { summary: string | null; connectors: number; shown: number },
	host: GroupsHost,
	ui: GroupsUi,
): void {
	const { t } = host;
	const key = String(c.id);
	const card = list.createEl('section', { cls: 'semantic-atlas-cluster' });
	card.style.setProperty('--sa-swatch', colourOf(c.id));
	const head = card.createDiv({ cls: 'semantic-atlas-cluster-head semantic-atlas-related-row' });
	const toggle = head.createEl('button', { cls: 'clickable-icon' });
	toggle.dataset.groupToggle = key;
	head.createSpan({ cls: 'semantic-atlas-swatch', attr: { 'aria-hidden': 'true' } });
	const titleAndScore = head.createDiv({ cls: 'semantic-atlas-related-title-score' });
	const title = titleAndScore.createEl('h3', { text: c.name });
	renderCompactGauge(titleAndScore, c.stability, 0, 1, t('clusters.stabilityMeter'), `${Math.round(c.stability * 100)} %`);
	if (c.manual) head.createSpan({ cls: 'semantic-atlas-badge', text: t('clusters.manual') });
	const rename = head.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': t('clusters.rename'), title: t('clusters.rename') } });
	setIcon(rename, 'pencil');
	rename.addEventListener('click', () => host.rename(head, title, c));

	const body = card.createDiv({ cls: 'semantic-atlas-cluster-body' });
	body.dataset.groupBody = key;
	if (info.summary) body.createEl('p', { cls: 'semantic-atlas-cluster-summary', text: info.summary });
	const facts = body.createEl('p', { cls: 'semantic-atlas-cluster-facts' });
	facts.appendText(`${t('clusters.notes', { count: c.size })} · ${t('clusters.stability', { percent: Math.round(c.stability * 100) })}`);
	if (info.connectors > 0) facts.appendText(` · ${t('clusters.connectors', { count: info.connectors })}`);
	if (c.stability < 0.6) body.createEl('p', { cls: 'semantic-atlas-warning', text: t('clusters.unstable') });
	if (c.terms.length > 0) {
		body.createEl('p', { cls: 'semantic-atlas-label', text: t('clusters.terms') });
		body.createEl('p', { cls: 'semantic-atlas-cluster-terms', text: c.terms.join(', ') });
	}
	body.createEl('p', { cls: 'semantic-atlas-label', text: t('clusters.members') });
	body.createEl('p', { cls: 'semantic-atlas-message', text: t('clusters.membersHelp') });
	const ul = body.createEl('ul', { cls: 'semantic-atlas-related-items semantic-atlas-cluster-members' });
	for (const id of c.members.slice(0, info.shown)) renderMember(ul, id, host, ui);
	if (c.members.length > info.shown) {
		const more = body.createEl('details');
		more.createEl('summary', { text: t('clusters.more', { count: c.members.length - info.shown }) });
		const rest = more.createEl('ul', { cls: 'semantic-atlas-related-items semantic-atlas-cluster-members' });
		for (const id of c.members.slice(info.shown)) renderMember(rest, id, host, ui);
	}

	const refresh = (): void => {
		const open = ui.cards.isOpen(key);
		body.hidden = !open;
		chevron(toggle, open, t(open ? 'clusters.collapse' : 'clusters.expand', { name: c.name }));
	};
	toggle.addEventListener('click', () => { ui.cards.toggle(key); refresh(); });
	ui.refresh.push(refresh);
	refresh();
}
