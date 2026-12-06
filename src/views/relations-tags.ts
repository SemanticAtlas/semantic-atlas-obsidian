import type { CollectedRelations, PropertyEdge } from '../adapter/collect';

// Colons are not valid in Obsidian file names; the prefix cannot collide with a vault path.
const PREFIX = 'semantic-atlas:tag:';
export const tagFromNodeId = (id: string): string | null => id.startsWith(PREFIX) ? id.slice(PREFIX.length) : null;

/** Add tag nodes and note-to-tag edges without modifying the cached notes. */
export function addTagNodes(data: CollectedRelations): CollectedRelations {
	const tags = new Map<string, string>();
	const edges: PropertyEdge[] = [...data.edges];
	for (const node of data.nodes) {
		const unique = new Set((data.tagsByNode.get(node.id) ?? []).map((tag) => tag.startsWith('#') ? tag : `#${tag}`));
		for (const tag of unique) {
			const id = PREFIX + tag;
			tags.set(id, tag);
			edges.push({ from: node.id, to: id, kind: 'link', count: 1 });
		}
	}
	const nodes = [...data.nodes, ...[...tags].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([id, label]) => ({ id, label }))];
	const tagsByNode = new Map(data.tagsByNode);
	for (const [id, tag] of tags) tagsByNode.set(id, [tag]);
	return { ...data, nodes, edges, tagsByNode };
}
