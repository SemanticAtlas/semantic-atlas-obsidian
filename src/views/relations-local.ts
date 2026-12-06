import type { LinkLayer } from '@semanticatlas/core';
import type { CollectedRelations, PropertyEdge } from '../adapter/collect';
import { tagFromNodeId } from './relations-tags';

export interface LocalRelationsOptions {
	incoming: boolean;
	outgoing: boolean;
	neighbor: boolean;
	depth: number;
	layers: readonly LinkLayer[];
}

/** Traverse the enabled directed links, then optionally include links between visible neighbors. */
export function localRelations(data: CollectedRelations, focus: string, options: LocalRelationsOptions): CollectedRelations {
	if (!data.nodes.some((node) => node.id === focus)) return data;
	const neighbors = new Map<string, string[]>();
	const add = (from: string, to: string): void => { const list = neighbors.get(from) ?? []; list.push(to); neighbors.set(from, list); };
	const enabled = (edge: PropertyEdge): boolean => edge.kind !== 'unresolved' && options.layers.includes(edge.kind);
	for (const edge of data.edges) {
		if (!enabled(edge)) continue;
		const tag = tagFromNodeId(edge.to) !== null;
		if (options.outgoing || tag) add(edge.from, edge.to);
		if (options.incoming || tag) add(edge.to, edge.from);
	}
	const depth = new Map<string, number>([[focus, 0]]), queue = [focus];
	for (let i = 0; i < queue.length; i++) {
		const node = queue[i]!;
		const level = depth.get(node)!;
		if (level >= options.depth) continue;
		for (const next of neighbors.get(node) ?? []) if (!depth.has(next)) { depth.set(next, level + 1); queue.push(next); }
	}
	const edges = data.edges.filter((edge) => {
		const a = depth.get(edge.from);
		if (a === undefined) return false;
		if (edge.kind === 'unresolved') return options.outgoing && a < options.depth;
		const b = depth.get(edge.to);
		if (b === undefined || !enabled(edge)) return false;
		if (tagFromNodeId(edge.to) !== null) return true;
		if (options.neighbor && a > 0 && b > 0) return true;
		return options.outgoing && b === a + 1 || options.incoming && a === b + 1;
	});
	return { ...data, nodes: data.nodes.filter((node) => depth.has(node.id)), edges };
}
