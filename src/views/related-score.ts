/** Add the similarity gauge and its value to a result's title row. */
export function renderRelatedScore(row: HTMLElement, score: number): void {
	const meta = row.createDiv({ cls: 'semantic-atlas-related-meta' });
	const bar = meta.createEl('meter', { cls: 'semantic-atlas-score' });
	bar.min = 0;
	bar.max = 1;
	bar.value = Math.max(0, score);
	bar.setAttribute('aria-label', score.toFixed(2));
	meta.createSpan({ text: score.toFixed(2) });
}
