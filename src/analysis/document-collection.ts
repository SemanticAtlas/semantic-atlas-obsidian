import { tokenize } from '@semanticatlas/core';
import { docOf, type DocCache, type NoteDoc } from './docs';

export interface DocumentSource {
	title: string;
	cache: DocCache | null;
	content: string;
	tags: readonly string[];
}

export interface AnalysisDocuments {
	docs: NoteDoc[];
	tags: string[][];
	texts: Map<string, string>;
	docFreq: Map<string, number>;
}

/** Prepare analysis inputs in index order; the caller owns the source and lifecycle. */
/** `onProgress` receives the number of notes read, every 200 notes and at the end. */
export async function collectAnalysisDocuments(ids: readonly string[], read: (id: string) => Promise<DocumentSource>, maxText: number, onProgress?: (done: number) => void): Promise<AnalysisDocuments> {
	const docs: NoteDoc[] = [];
	const tags: string[][] = [];
	const texts = new Map<string, string>();
	const docFreq = new Map<string, number>();
	for (const id of ids) {
		const source = await read(id);
		const doc = docOf(source.title, source.cache, source.content, maxText);
		docs.push(doc);
		tags.push(source.tags.map((tag) => tag.replace(/^#/, '')));
		const text = `${doc.title}\n${doc.text ?? ''}`;
		texts.set(id, text);
		for (const word of new Set(tokenize(text))) docFreq.set(word, (docFreq.get(word) ?? 0) + 1);
		if (onProgress && (docs.length % 200 === 0 || docs.length === ids.length)) onProgress(docs.length);
	}
	return { docs, tags, texts, docFreq };
}
