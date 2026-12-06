import type { NoteHit } from '../indexing/query-types';
import type { EditorSuggestTriggerInfo } from 'obsidian';

/** Find an insertion range only in ordinary Markdown text. */
export function findInlineTrigger(lines: readonly string[], line: number, ch: number, trigger: string): EditorSuggestTriggerInfo | null {
	const current = lines[line]?.slice(0, ch);
	if (current === undefined || !trigger) return null;
	const start = current.lastIndexOf(trigger);
	if (start < 0) return null;
	let frontmatter = lines[0]?.trim() === '---';
	let fence: string | null = null;
	for (let i = 0; i < line; i++) {
		const text = lines[i] ?? '';
		if (frontmatter) { if (i > 0 && /^(---|\.\.\.)\s*$/.test(text)) frontmatter = false; continue; }
		const mark = text.match(/^\s{0,3}(`{3,}|~{3,})/)?.[1];
		if (mark) {
			if (!fence) fence = mark;
			else if (mark[0] === fence[0] && mark.length >= fence.length) fence = null;
		}
	}
	if (frontmatter || fence || /^\s{0,3}(`{3,}|~{3,})/.test(current)) return null;
	const prefix = current.slice(0, start);
	let delimiter = 0;
	for (const match of prefix.matchAll(/`+/g)) {
		let backslashes = 0;
		for (let i = match.index - 1; i >= 0 && prefix[i] === '\\'; i--) backslashes++;
		if (backslashes % 2) continue;
		if (!delimiter) delimiter = match[0].length;
		else if (delimiter === match[0].length) delimiter = 0;
	}
	if (delimiter) return null;
	if (prefix.lastIndexOf('[') > prefix.lastIndexOf(']') || /\]\([^)]*$/.test(prefix)) return null;
	return { start: { line, ch: start }, end: { line, ch }, query: current.slice(start + trigger.length) };
}

/** Keep semantic neighbours in order, then append distinct extra candidates. */
export function mergeInlineCandidates(base: readonly NoteHit[], extra: readonly NoteHit[], query: string, linked: ReadonlySet<string>, matches: (id: string) => boolean, limit: number): NoteHit[] {
	const seen = new Set<string>();
	const out: NoteHit[] = [];
	for (const [hits, filter] of [[base, !!query.trim()], [extra, false]] as const) for (const hit of hits) {
		if (linked.has(hit.id) || seen.has(hit.id) || (filter && !matches(hit.id))) continue;
		seen.add(hit.id);
		out.push(hit);
		if (out.length >= limit) return out;
	}
	return out;
}
