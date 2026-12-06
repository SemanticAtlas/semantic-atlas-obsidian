import { afterEach, describe, expect, it, vi } from 'vitest';
import { TFile } from 'obsidian';
import { InlineSuggestions } from '../src/views/inline-suggestions';

vi.mock('obsidian', () => ({
	TFile: class {},
	EditorSuggest: class { app: unknown; context: unknown = null; limit = 10; constructor(app: unknown) { this.app = app; } },
}));
afterEach(() => vi.useRealTimers());

describe('editor link suggestions', () => {
	it('replaces precisely the trigger range with the configured link format', () => {
		const file = Object.assign(new TFile(), { path: 'target.md', basename: 'target' });
		const replaceRange = vi.fn();
		const editor = { getRange: () => ';;tar', replaceRange };
		const app = { vault: { getFileByPath: () => file }, fileManager: { generateMarkdownLink: vi.fn(() => '[[target]]') } };
		const plugin = { app, settings: { inlineSuggestions: { trigger: ';;' } } };
		const view = new InlineSuggestions(plugin as never);
		view.context = { editor, file: { path: 'source.md' }, start: { line: 2, ch: 3 }, end: { line: 2, ch: 8 }, query: 'tar' } as never;
		view.selectSuggestion({ id: 'target.md', score: 1, passage: null });
		expect(replaceRange).toHaveBeenCalledWith('[[target]]', { line: 2, ch: 3 }, { line: 2, ch: 8 });
	});
	it('falls back to word search without attempting an embedding on a shared index', async () => {
		vi.useFakeTimers();
		vi.stubGlobal('window', globalThis);
		const target = Object.assign(new TFile(), { path: 'sea.md', basename: 'sea' });
		const index = { related: () => [], canEmbedQueries: () => false, isReadOnly: () => true, search: vi.fn(async () => [{ id: 'sea.md', score: 0.5, passage: null }]), embedText: vi.fn() };
		const app = { vault: { getFileByPath: () => target }, metadataCache: { resolvedLinks: {}, getFileCache: () => ({}) } };
		const view = new InlineSuggestions({ app, index, settings: { inlineSuggestions: { limit: 10 } } } as never);
		const pending = view.getSuggestions({ query: 'sea', file: { path: 'source.md' } } as never);
		await vi.runAllTimersAsync();
		expect((await pending).map((hit) => hit.id)).toEqual(['sea.md']);
		expect(index.embedText).not.toHaveBeenCalled();
	});
});
