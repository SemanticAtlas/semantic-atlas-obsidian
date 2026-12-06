import { describe, expect, it } from 'vitest';
import { renderRelatedScore } from '../src/views/related-score';

class Element {
	children: Element[] = [];
	attributes: Record<string, string> = {};
	text = '';
	min = 0;
	max = 0;
	value = 0;
	createDiv(): Element { const child = new Element(); this.children.push(child); return child; }
	createEl(): Element { const child = new Element(); this.children.push(child); return child; }
	createSpan(options: { text: string }): Element { const child = new Element(); child.text = options.text; this.children.push(child); return child; }
	setAttribute(name: string, value: string): void { this.attributes[name] = value; }
}

describe('related note score', () => {
	it('adds the accessible gauge and numeric value to the supplied title row', () => {
		const row = new Element();
		renderRelatedScore(row as unknown as HTMLElement, 0.73);
		const score = row.children[0]!;
		expect(score.children[0]).toMatchObject({ min: 0, max: 1, value: 0.73, attributes: { 'aria-label': '0.73' } });
		expect(score.children[1]?.text).toBe('0.73');
	});
});
