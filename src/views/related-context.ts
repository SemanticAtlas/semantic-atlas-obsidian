export type RelatedLinkKind = 'semantic' | 'incoming' | 'outgoing';

/** Semantic ranking applies to all results; explicit links are independent and may be bidirectional. */
export function relatedLinkKinds(links: Record<string, Record<string, number>>, source: string, target: string): RelatedLinkKind[] {
	const result: RelatedLinkKind[] = ['semantic'];
	if ((links[target]?.[source] ?? 0) > 0) result.push('incoming');
	if ((links[source]?.[target] ?? 0) > 0) result.push('outgoing');
	return result;
}

/** The start of a Markdown document, excluding a complete YAML frontmatter block. */
export function relatedBeginning(content: string, limit: number): string {
	const body = content.replace(/^---[ \t]*\r?\n(?:[\s\S]*?\r?\n)?---[ \t]*(?:\r?\n|$)/, '').trim();
	const size = Math.max(0, Math.floor(limit));
	if (body.length <= size) return body;
	let beginning = body.slice(0, size);
	const last = beginning.charCodeAt(beginning.length - 1);
	if (last >= 0xd800 && last <= 0xdbff) beginning = beginning.slice(0, -1);
	return `${beginning.trimEnd()}…`;
}
