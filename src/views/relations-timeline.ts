import type { CollectedRelations } from '../adapter/collect';
import { tagFromNodeId } from './relations-tags';

/** Limit the graph to files created by the cutoff, retaining tag nodes connected to those files. */
export function relationsAtTime(data: CollectedRelations, dates: ReadonlyMap<string, number>, cutoff: number): CollectedRelations {
	const visible = new Set(data.nodes.filter((node) => !tagFromNodeId(node.id) && (dates.get(node.id) ?? -Infinity) <= cutoff).map((node) => node.id));
	for (const edge of data.edges) if (visible.has(edge.from) && tagFromNodeId(edge.to)) visible.add(edge.to);
	return {
		...data,
		nodes: data.nodes.filter((node) => visible.has(node.id)),
		edges: data.edges.filter((edge) => visible.has(edge.from) && (edge.kind === 'unresolved' || visible.has(edge.to))),
	};
}
