import { describe, expect, it } from 'vitest';
import { collectRelations, relationOverlays, type SourceNote } from '../src/adapter/collect';
import { filterRelations } from '../src/views/relations-filter';

const notes: SourceNote[] = [
	{ path: 'A.md', title: 'A', references: [
		{ kind: 'property', propertyName: 'see also', link: 'B', original: '[[B]]' },
		{ kind: 'property', propertyName: 'see also', link: 'B', original: '[[B|alias]]' },
		{ kind: 'property', propertyName: 'MOC', link: 'B', original: '[[B]]' },
		{ kind: 'property', propertyName: 'references', link: 'https://example.org', original: '[source](https://example.org)' },
		{ kind: 'property', propertyName: 'references', link: 'mailto:example@example.org', original: '[mail](mailto:example@example.org)' },
		{ kind: 'property', propertyName: 'MOC', link: 'Missing', original: '[[Missing]]' },
		{ kind: 'link', link: 'C', original: '[[C]]' },
	] },
	{ path: 'B.md', title: 'B', references: [{ kind: 'property', propertyName: 'type', link: 'A', original: '[[A]]' }] },
	{ path: 'C.md', title: 'C', references: [] },
];
const resolveForTest = (link: string): string | null => ({ A: 'A.md', B: 'B.md', C: 'C.md' } as Record<string, string>)[link] ?? null;
const data = collectRelations(notes, resolveForTest);
const filter = { query: '', hideOrphans: false, showUnresolved: true, layers: ['link', 'embed', 'property'] as const };

describe('property link provenance', () => {
	it('preserves direction, property names, multiple values and unresolved targets without treating URLs as notes', () => {
		expect(data.edges).toContainEqual({ from: 'A.md', to: 'B.md', kind: 'property', propertyName: 'see also', syntax: 'wiki', target: 'note', count: 2 });
		expect(data.edges).toContainEqual({ from: 'A.md', to: 'B.md', kind: 'property', propertyName: 'MOC', syntax: 'wiki', target: 'note', count: 1 });
		expect(data.edges).toContainEqual({ from: 'B.md', to: 'A.md', kind: 'property', propertyName: 'type', syntax: 'wiki', target: 'note', count: 1 });
		expect(data.edges).toContainEqual({ from: 'A.md', to: 'Missing', kind: 'unresolved', propertyName: 'MOC', syntax: 'wiki', count: 1 });
		expect(data.edges.some((edge) => edge.to.includes('example.org'))).toBe(false);
	});
	it('retains individual paths when multiple list entries link the same notes', () => {
		const links = collectRelations([{ path: 'A.md', title: 'A', references: [
			{ kind: 'property', propertyName: 'topics', propertyPath: 'topics.0', link: 'B', original: '[[B]]' },
			{ kind: 'property', propertyName: 'topics', propertyPath: 'topics.2', link: 'B', original: '[[B]]' },
		] }], resolveForTest);
		expect(links.edges[0]).toMatchObject({ propertyName: 'topics', propertyPaths: ['topics.0', 'topics.2'], count: 2 });
	});
	it('filters only property edges, leaving other link types and other directions untouched', () => {
		const result = filterRelations(data, { ...filter, propertyName: 'MOC' });
		expect(result.edges.filter((edge) => edge.kind === 'property' || edge.kind === 'unresolved').map((edge) => edge.propertyName)).toEqual(['MOC', 'MOC']);
		expect(result.edges.some((edge) => edge.kind === 'link' && edge.to === 'C.md')).toBe(true);
	});
	it('does not show unresolved property links while the property layer is disabled', () => {
		const result = filterRelations(data, { ...filter, layers: ['link'] });
		expect(result.edges.some((edge) => edge.kind === 'unresolved' && edge.propertyName === 'MOC')).toBe(false);
	});
	it('does not suggest an existing link merely because its property is filtered out', () => {
		const filtered = filterRelations(data, { ...filter, propertyName: 'type' });
		const analysis = { notes: new Map([['A.md', null], ['B.md', null], ['C.md', null]]), knn: { k: 0, neighbours: new Uint32Array() }, suggestions: { items: [{ a: 'A.md', b: 'B.md' }, { a: 'A.md', b: 'C.md' }] } };
		expect(relationOverlays(filtered, analysis, 0, 10, data.edges)).toEqual([]);
	});
});

describe('local property link details', () => {
	it('limits provenance to the local graph neighbourhood and enabled layers', async () => {
		const { propertyLinksInScope } = await import('../src/views/property-relations');
		const local = propertyLinksInScope(data.edges, ['property'], 'B.md', 1, true);
		expect(local.some((edge) => edge.from === 'A.md' && edge.to === 'B.md')).toBe(true);
		expect(local.some((edge) => edge.from === 'A.md' && edge.to === 'Missing')).toBe(true);
		expect(propertyLinksInScope(data.edges, ['link'], 'B.md', 1, true)).toEqual([]);
	});
});
