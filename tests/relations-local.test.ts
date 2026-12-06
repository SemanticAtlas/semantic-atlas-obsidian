import { describe, expect, it } from 'vitest';
import { collectRelations } from '../src/adapter/collect';
import { localRelations } from '../src/views/relations-local';

const graph = collectRelations([
	{ path: 'a.md', title: 'A', references: [{ kind: 'link', link: 'b', original: '[[b]]' }] },
	{ path: 'b.md', title: 'B', references: [{ kind: 'link', link: 'c', original: '[[c]]' }] },
	{ path: 'c.md', title: 'C', references: [{ kind: 'link', link: 'a', original: '[[a]]' }] },
], (link) => `${link}.md`);

describe('local link directions', () => {
	it('keeps incoming and outgoing neighbors and optionally links between them', () => {
		const options = { incoming: true, outgoing: true, neighbor: false, depth: 1, layers: ['link'] as const };
		const local = localRelations(graph, 'a.md', options);
		expect(local.nodes.map((node) => node.id)).toEqual(['a.md', 'b.md', 'c.md']);
		expect(local.edges.map((edge) => `${edge.from}:${edge.to}`)).toEqual(['a.md:b.md', 'c.md:a.md']);
		expect(localRelations(graph, 'a.md', { ...options, neighbor: true }).edges).toHaveLength(3);
	});
	it('follows directions across multiple levels', () => {
		const options = { incoming: false, outgoing: true, neighbor: false, depth: 2, layers: ['link'] as const };
		const local = localRelations(graph, 'a.md', options);
		expect(local.nodes.map((node) => node.id)).toEqual(['a.md', 'b.md', 'c.md']);
		expect(local.edges.map((edge) => `${edge.from}:${edge.to}`)).toEqual(['a.md:b.md', 'b.md:c.md']);
		expect(localRelations(graph, 'a.md', { ...options, incoming: false, outgoing: false }).nodes.map((node) => node.id)).toEqual(['a.md']);
	});
	it('does not traverse hidden layers or draw missing targets beyond the selected depth', () => {
		const missing = collectRelations([
			{ path: 'a.md', title: 'A', references: [{ kind: 'link', link: 'b', original: '[[b]]' }] },
			{ path: 'b.md', title: 'B', references: [{ kind: 'link', link: 'absent', original: '[[absent]]' }] },
		], (link) => link === 'b' ? 'b.md' : null);
		const options = { incoming: true, outgoing: true, neighbor: false, depth: 1, layers: ['link'] as const };
		expect(localRelations(missing, 'a.md', options).edges).toHaveLength(1);
		expect(localRelations(missing, 'a.md', { ...options, depth: 2 }).edges).toHaveLength(2);
		expect(localRelations(missing, 'a.md', { ...options, layers: [] }).nodes.map((node) => node.id)).toEqual(['a.md']);
	});
});
