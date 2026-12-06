import { describe, expect, it } from 'vitest';
import { frontmatterProperty, readNotes } from '../src/adapter/vault';

describe('frontmatter link adapter', () => {
	it('resolves list and nested paths without assuming a vault convention', () => {
		expect(frontmatterProperty('topics.2', { topics: ['x'] })).toBe('topics');
		expect(frontmatterProperty('schema.source.1', { schema: {}, 'schema.source': ['x'] })).toBe('schema.source');
		expect(frontmatterProperty('unknown.0', undefined)).toBe('unknown.0');
	});
	it('preserves the key on every cached link without converting text or URLs', () => {
		const file = { path: 'A.md', basename: 'A' };
		const app = {
			vault: { getMarkdownFiles: () => [file] },
			metadataCache: { getFileCache: () => ({ frontmatter: { MOC: ['text', 'https://example.org', '[[B]]', '[[C]]'], type: '[[D]]' }, frontmatterLinks: [
				{ key: 'MOC.2', link: 'B', original: '[[B]]' }, { key: 'MOC.3', link: 'C', original: '[[C]]' },
				{ key: 'type', link: 'D', original: '[[D]]' },
			] }) },
		};
		expect(readNotes(app as never)[0]!.references).toEqual([
			{ kind: 'property', propertyName: 'MOC', propertyPath: 'MOC.2', link: 'B', original: '[[B]]' },
			{ kind: 'property', propertyName: 'MOC', propertyPath: 'MOC.3', link: 'C', original: '[[C]]' },
			{ kind: 'property', propertyName: 'type', link: 'D', original: '[[D]]' },
		]);
	});
});
