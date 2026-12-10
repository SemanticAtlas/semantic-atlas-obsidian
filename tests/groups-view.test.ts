import { describe, expect, it, vi } from 'vitest';
import type { ClusterInfo } from '@semanticatlas/core';
import { createTranslator } from '../src/i18n';
import { newGroupsUi, renderClusterCard, renderGroupsToolbar, type GroupsHost } from '../src/views/groups-view';

class El {
	tag: string;
	children: El[] = [];
	text = '';
	cls = '';
	hidden = false;
	attributes: Record<string, string> = {};
	dataset: Record<string, string> = {};
	style = { setProperty: (_k: string, _v: string) => {} };
	listeners = new Map<string, (e?: unknown) => void>();
	checked = false;
	type = '';
	constructor(tag = 'div') { this.tag = tag; }
	createEl(tag: string, o?: { text?: string; cls?: string; attr?: Record<string, string>; type?: string }): El {
		const el = new El(tag);
		el.text = o?.text ?? '';
		el.cls = o?.cls ?? '';
		el.attributes = { ...(o?.attr ?? {}) };
		el.type = o?.type ?? '';
		this.children.push(el);
		return el;
	}
	createDiv(o?: { text?: string; cls?: string; attr?: Record<string, string> }): El { return this.createEl('div', o); }
	createSpan(o?: { text?: string; cls?: string; attr?: Record<string, string> }): El { return this.createEl('span', o); }
	setText(t: string): void { this.text = t; }
	addClass(c: string): void { this.cls = `${this.cls} ${c}`.trim(); }
	appendText(t: string): void { this.text += t; }
	empty(): void { this.children = []; this.text = ''; }
	setAttribute(k: string, v: string): void { this.attributes[k] = v; }
	addEventListener(k: string, f: (e?: unknown) => void): void { this.listeners.set(k, f); }
	click(): void { this.listeners.get('click')?.({ preventDefault: () => {} }); }
	all(): El[] { return [this, ...this.children.flatMap((c) => c.all())]; }
	find(p: (e: El) => boolean): El[] { return this.all().filter(p); }
}

const t = createTranslator('en');
const cluster: ClusterInfo = { id: 3, name: 'Music', manual: false, terms: ['jazz', 'rock'], size: 12, stability: 0.82, conductance: 0.2, silhouette: 0.3, members: ['a.md', 'b.md', 'c.md'] };

function host(overrides: Partial<GroupsHost> = {}): GroupsHost & { previews: string[]; shown: string[] } {
	const previews: string[] = [];
	const shown: string[] = [];
	return {
		previews,
		shown,
		t,
		title: (id) => id.replace(/\.md$/, ''),
		noteLink: (parent, id) => (parent as unknown as El).createEl('a', { text: id.replace(/\.md$/, ''), cls: 'internal-link' }) as unknown as HTMLElement,
		centrality: (id) => (id === 'a.md' ? 0.71 : id === 'b.md' ? -0.2 : Number.NaN),
		role: (id) => (id === 'b.md' ? 'connector' : 'core'),
		beginning: async (id) => { previews.push(id); return `Beginning of ${id}`; },
		rename: vi.fn(),
		showOnMap: (id) => { shown.push(id); },
		setPreview: vi.fn(),
		...overrides,
	};
}

describe('groups view', () => {
	it('shows a small gauge with its value for the stability and for each note, not full-width meters', () => {
		const list = new El();
		renderClusterCard(list as unknown as HTMLElement, cluster, { summary: null, connectors: 1, shown: 10 }, host(), newGroupsUi(false));
		const meters = list.find((e) => e.tag === 'meter');
		expect(meters.length).toBe(1 + 2); // stability + the two notes with a value
		expect(meters.every((m) => m.cls.includes('semantic-atlas-score'))).toBe(true);
		const texts = list.all().map((e) => e.text);
		expect(texts).toContain('0.71');
		expect(texts).toContain('−0.20');
		expect(texts).toContain('82 %');
		expect(list.find((e) => e.cls.includes('semantic-atlas-meter')).length).toBe(0);
	});

	it('puts the actions of a note at the end of its row: its role and showing it on the map', () => {
		const list = new El();
		const h = host();
		renderClusterCard(list as unknown as HTMLElement, cluster, { summary: null, connectors: 1, shown: 10 }, h, newGroupsUi(false));
		const rows = list.find((e) => e.dataset.groupMember !== undefined);
		expect(rows.map((r) => r.dataset.groupMember)).toEqual(['a.md', 'b.md', 'c.md']);
		const row = rows[1]!.children.find((c) => c.cls.includes('semantic-atlas-related-row'))!;
		const last = row.children[row.children.length - 1]!;
		expect(last.attributes['aria-label']).toBe(t('clusters.showOnMap', { note: 'b' }));
		last.click();
		expect(h.shown).toEqual(['b.md']);
		expect(row.find((e) => e.attributes['aria-label'] === t('role.connector')).length).toBe(1);
	});

	it('collapses and expands a cluster card with its chevron, and all cards from the toolbar', () => {
		const list = new El();
		const ui = newGroupsUi(false);
		const h = host();
		renderClusterCard(list as unknown as HTMLElement, cluster, { summary: null, connectors: 0, shown: 10 }, h, ui);
		const body = list.find((e) => e.dataset.groupBody === '3')[0]!;
		const chevron = list.find((e) => e.dataset.groupToggle === '3')[0]!;
		expect(body.hidden).toBe(false);
		chevron.click();
		expect(body.hidden).toBe(true);
		expect(chevron.attributes['aria-expanded']).toBe('false');
		const bar = new El();
		renderGroupsToolbar(bar as unknown as HTMLElement, h, ui);
		bar.find((e) => e.attributes['aria-label'] === t('clusters.expandAll'))[0]!.click();
		expect(body.hidden).toBe(false);
		bar.find((e) => e.attributes['aria-label'] === t('clusters.collapseAll'))[0]!.click();
		expect(body.hidden).toBe(true);
	});

	it('shows note previews only when the preview is on, read when a note row is expanded', async () => {
		const off = new El();
		const h = host();
		renderClusterCard(off as unknown as HTMLElement, cluster, { summary: null, connectors: 0, shown: 10 }, h, newGroupsUi(false));
		expect(off.find((e) => e.dataset.memberToggle !== undefined).length).toBe(0);
		const on = new El();
		renderClusterCard(on as unknown as HTMLElement, cluster, { summary: null, connectors: 0, shown: 10 }, h, newGroupsUi(true));
		const toggles = on.find((e) => e.dataset.memberToggle !== undefined);
		expect(toggles.length).toBe(3);
		expect(h.previews).toEqual([]);
		toggles[0]!.click();
		await vi.waitFor(() => expect(h.previews).toEqual(['a.md']));
		expect(on.all().some((e) => e.text === 'Beginning of a.md')).toBe(true);
	});

	it('turns the preview on or off from the toolbar', () => {
		const bar = new El();
		const setPreview = vi.fn();
		renderGroupsToolbar(bar as unknown as HTMLElement, host({ setPreview }), newGroupsUi(false));
		const box = bar.find((e) => e.tag === 'input')[0]!;
		box.checked = true;
		box.listeners.get('change')?.();
		expect(setPreview).toHaveBeenCalledWith(true);
	});

	it('lists the notes beyond the first ones in a collapsed section', () => {
		const list = new El();
		renderClusterCard(list as unknown as HTMLElement, { ...cluster, members: ['a.md', 'b.md', 'c.md'] }, { summary: null, connectors: 0, shown: 2 }, host(), newGroupsUi(false));
		const more = list.find((e) => e.tag === 'details');
		expect(more.length).toBe(1);
		expect(more[0]!.find((e) => e.dataset.groupMember !== undefined).map((e) => e.dataset.groupMember)).toEqual(['c.md']);
	});
});
