import { describe, expect, it } from 'vitest';
import { collectRelations } from '../src/adapter/collect';
import { addTagNodes } from '../src/views/relations-tags';
import { relationsAtTime } from '../src/views/relations-timeline';

describe('link graph time-lapse', () => {
	it('keeps notes created by the cutoff, their tags, and links between visible nodes', () => {
		const data = addTagNodes(collectRelations([
			{ path: 'a.md', title: 'A', tags: ['#one'], references: [{ kind: 'link', link: 'b', original: '[[b]]' }] },
			{ path: 'b.md', title: 'B', tags: ['#two'], references: [] },
		], () => 'b.md'));
		const dates = new Map([['a.md', 10], ['b.md', 20]]);
		const early = relationsAtTime(data, dates, 15);
		expect(early.nodes.map((node) => node.label)).toEqual(['A', '#one']);
		expect(early.edges.map((edge) => edge.from)).toEqual(['a.md']);
		expect(relationsAtTime(data, dates, 20).nodes).toHaveLength(4);
	});
});
