/**
 * Reads the notes and their references from Obsidian's metadata cache. No Markdown is parsed
 * here: links, embeds and front-matter links come from `getFileCache`.
 */
import { getAllTags, type App } from 'obsidian';
import type { LinkResolver, SourceAttachment, SourceNote, SourceReference } from './collect';

/** Resolve an Obsidian cache path to the top-level frontmatter property. */
export function frontmatterProperty(path: string, frontmatter: Record<string, unknown> | undefined): string {
	if (!frontmatter) return path;
	const matches = Object.keys(frontmatter).filter((key) => path === key || path.startsWith(`${key}.`));
	return matches.sort((a, b) => b.length - a.length)[0] ?? path;
}

export function readNotes(app: App): SourceNote[] {
	return app.vault.getMarkdownFiles().map((file) => {
		const cache = app.metadataCache.getFileCache(file);
		const references: SourceReference[] = [
			...(cache?.links ?? []).map((l) => ({ kind: 'link' as const, link: l.link, original: l.original })),
			...(cache?.embeds ?? []).map((l) => ({ kind: 'embed' as const, link: l.link, original: l.original })),
			...(cache?.frontmatterLinks ?? []).map((l) => {
				const propertyName = frontmatterProperty(l.key, cache?.frontmatter);
				return { kind: 'property' as const, link: l.link, original: l.original, propertyName, ...(propertyName === l.key ? {} : { propertyPath: l.key }) };
			}),
		];
		return { path: file.path, title: file.basename, references, tags: cache ? (getAllTags(cache) ?? []) : [] };
	});
}

export function readAttachments(app: App): SourceAttachment[] {
	return app.vault.getFiles()
		.filter((file) => file.extension.toLowerCase() !== 'md')
		.map((file) => ({ path: file.path, title: file.name }));
}

export function linkResolver(app: App): LinkResolver {
	return (linkpath, sourcePath) => app.metadataCache.getFirstLinkpathDest(linkpath, sourcePath)?.path ?? null;
}
