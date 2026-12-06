import { resolveSubpath, stripHeading, stripHeadingForLink, type App, type TFile } from 'obsidian';
import { passageSubpath } from './passage-link';

/** Confirm the generated subpath resolves to the intended heading in Obsidian's cache. */
export function passageSubpathForFile(app: App, file: TFile, passage?: readonly string[]): string {
	if (app.vault.getFileByPath(file.path) !== file || !passage?.length) return '';
	const cache = app.metadataCache.getFileCache(file);
	if (!cache) return '';
	const subpath = passageSubpath(passage, (cache.headings ?? []).map((heading) => heading.heading), stripHeading, stripHeadingForLink);
	if (!subpath) return '';
	const resolved = resolveSubpath(cache, subpath);
	return resolved?.type === 'heading' && resolved.current.heading === passage.at(-1) ? subpath : '';
}
