/** Return a heading subpath only if the target is unambiguous after Obsidian normalization. */
export function passageSubpath(passage: readonly string[] | undefined, headings: readonly string[], normalize: (value: string) => string, prepare: (value: string) => string): string {
	const heading = passage?.at(-1);
	if (!heading || !headings.includes(heading)) return '';
	const target = normalize(heading).trim().toLocaleLowerCase();
	if (!target || headings.filter((entry) => normalize(entry).trim().toLocaleLowerCase() === target).length !== 1) return '';
	const safe = prepare(heading).trim();
	return safe && normalize(safe).trim().toLocaleLowerCase() === target ? `#${safe}` : '';
}
