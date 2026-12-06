import { passageSubpathForFile } from './passage-link-obsidian';
import { EditorSuggest, TFile, type Editor, type EditorPosition, type EditorSuggestContext, type EditorSuggestTriggerInfo } from 'obsidian';
import type SemanticAtlasPlugin from '../main';
import type { NoteHit } from '../indexing/query-types';
import { bindNoteHover } from './hover-preview';
import { findInlineTrigger, mergeInlineCandidates } from './inline-suggestions-logic';

/** Offers an explicit link insertion without changing the destination note. */
export class InlineSuggestions extends EditorSuggest<NoteHit> {
	private ticket = 0;
	constructor(private readonly plugin: SemanticAtlasPlugin) { super(plugin.app); }

	onTrigger(cursor: EditorPosition, editor: Editor, file: TFile | null): EditorSuggestTriggerInfo | null {
		this.ticket++;
		const settings = this.plugin.settings.inlineSuggestions;
		if (!settings.enabled || !file || !this.plugin.index.isReady() || !this.plugin.index.hasNote(file.path)) return null;
		if (!editor.getLine(cursor.line).slice(0, cursor.ch).includes(settings.trigger)) return null;
		this.limit = settings.limit;
		return findInlineTrigger(editor.getValue().split('\n'), cursor.line, cursor.ch, settings.trigger);
	}

	async getSuggestions(context: EditorSuggestContext): Promise<NoteHit[]> {
		const ticket = ++this.ticket;
		const index = this.plugin.index;
		const resolved = this.app.metadataCache.resolvedLinks;
		const linked = new Set(Object.keys(resolved[context.file.path] ?? {}));
		for (const [other, targets] of Object.entries(resolved)) if (context.file.path in targets) linked.add(other);
		linked.add(context.file.path);
		const base = index.related(context.file.path, 100 + linked.size);
		const term = context.query.trim().toLocaleLowerCase();
		const matches = (id: string): boolean => {
			const file = this.app.vault.getFileByPath(id);
			if (!(file instanceof TFile)) return false;
			const aliases: unknown = this.app.metadataCache.getFileCache(file)?.frontmatter?.aliases;
			const names: unknown[] = [file.basename, ...(Array.isArray(aliases) ? aliases as unknown[] : typeof aliases === 'string' ? [aliases] : [])];
			return names.some((name) => typeof name === 'string' && name.toLocaleLowerCase().includes(term));
		};
		let extra: NoteHit[] = [];
		if (term) {
			await new Promise<void>((resolve) => window.setTimeout(resolve, 300));
			if (ticket !== this.ticket) return [];
			try {
				if (index.canEmbedQueries()) {
					const lines = context.editor.getValue().split('\n');
					let first = context.start.line, last = first;
					while (first > 0 && lines[first - 1]?.trim()) first--;
					while (last + 1 < lines.length && lines[last + 1]?.trim()) last++;
					const paragraph = lines.slice(first, last + 1).join('\n').slice(0, 4000);
					const vector = await index.embedText(paragraph);
					extra = index.relatedFromVector(vector, context.file.path, 50 + linked.size);
				} else if (index.isReadOnly()) extra = await index.search(term, 50);
			} catch (error) { this.plugin.log.debug('inline suggestions', error); }
		}
		if (ticket !== this.ticket) return [];
		return mergeInlineCandidates(base, extra, term, linked, matches, this.limit).filter((hit) => this.app.vault.getFileByPath(hit.id) instanceof TFile);
	}

	renderSuggestion(hit: NoteHit, el: HTMLElement): void {
		const file = this.app.vault.getFileByPath(hit.id);
		if (!(file instanceof TFile)) return;
		bindNoteHover(this.app, el, file.path, hit.passage?.headings);
		el.createDiv({ text: file.basename });
		el.createDiv({ cls: 'semantic-atlas-message', text: `${file.parent?.path ?? '/'} · ${hit.score.toFixed(2)}` });
	}

	selectSuggestion(hit: NoteHit): void {
		const context = this.context;
		const file = this.app.vault.getFileByPath(hit.id);
		if (!context || !(file instanceof TFile)) return;
		const expected = this.plugin.settings.inlineSuggestions.trigger + context.query;
		if (context.editor.getRange(context.start, context.end) !== expected) return;
		const link = this.app.fileManager.generateMarkdownLink(file, context.file.path, passageSubpathForFile(this.app, file, hit.passage?.headings));
		context.editor.replaceRange(link, context.start, context.end);
	}
}
