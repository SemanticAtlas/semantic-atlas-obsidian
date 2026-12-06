import type { LinkLayer } from '@semanticatlas/core';
import type { PropertyEdge } from '../adapter/collect';

/** Property links in the same induced neighbourhood as the graph. */
export function propertyLinksInScope(edges: readonly PropertyEdge[], layers: readonly LinkLayer[], focus: string | null, depth: number, showUnresolved: boolean): PropertyEdge[] {
	if (!layers.includes('property')) return [];
	let visible: Set<string> | null = null;
	if (focus !== null) {
		const neighbours = new Map<string, Set<string>>();
		const add = (from: string, to: string): void => {
			let set = neighbours.get(from);
			if (!set) { set = new Set(); neighbours.set(from, set); }
			set.add(to);
		};
		for (const edge of edges) {
			if (edge.kind === 'unresolved' || !layers.includes(edge.kind)) continue;
			add(edge.from, edge.to);
			add(edge.to, edge.from);
		}
		visible = new Set([focus]);
		let frontier = [focus];
		for (let i = 0; i < depth && frontier.length; i++) {
			const next: string[] = [];
			for (const id of frontier) for (const neighbour of neighbours.get(id) ?? []) {
				if (!visible.has(neighbour)) { visible.add(neighbour); next.push(neighbour); }
			}
			frontier = next;
		}
	}
	return edges.filter((edge) => {
		if (visible && !visible.has(edge.from)) return false;
		if (edge.kind === 'unresolved') return showUnresolved && edge.propertyName !== undefined;
		return edge.kind === 'property' && (!visible || visible.has(edge.to));
	});
}
