import { passageSubpathForFile } from './passage-link-obsidian';
import { bindNoteHover } from './hover-preview';
import { ItemView, Notice, TFile, setIcon, type ViewStateResult, type WorkspaceLeaf } from 'obsidian';
import type SemanticAtlasPlugin from '../main';
import type { IndexState, NoteHit } from '../indexing/service';
import { selectRelatedHits, setRelatedPreference, type RelatedPreferenceKind } from '../indexing/related-preferences';
import { IndexProgress } from './index-progress';
import { compileRelatedFilters, matchesRelatedFilters, type RelatedFilters } from '../indexing/related-filters';
import { RelatedDisclosure, readRelatedVisibility } from './related-disclosure';
import { relatedBeginning, relatedLinkKinds } from './related-context';
import { readRelatedScorePosition, renderRelatedScore, type RelatedScorePosition } from './related-score';

export const VIEW_TYPE_RELATED = 'semantic-atlas-related';

interface RelatedState extends Record<string, unknown> {
	hideLinked: boolean;
	filters: RelatedFilters;
	showNoteContent: boolean;
	showBeginning: boolean;
	scorePosition: RelatedScorePosition;
}

const RESULTS = 15;
const EMPTY_FILTERS: RelatedFilters = { includePaths: '', excludePaths: '', includeProperties: '', excludeProperties: '' };

/** Notes closest by meaning to the active note, with the passage that makes them close. */
export class RelatedNotesView extends ItemView {
	private state: RelatedState = { hideLinked: false, filters: { ...EMPTY_FILTERS }, showNoteContent: false, showBeginning: false, scorePosition: 'left' };
	private readonly disclosure = new RelatedDisclosure();
	private readonly fullContentDisclosure = new RelatedDisclosure(false);
	private optionsOpen = false;
	private filtersOpen = false;
	private filterTimer: number | null = null;
	private paused = false;
	private current: string | null = null;
	private textSource: { text: string; vector: Float32Array; model: string } | null = null;
	private sourceTicket = 0;
	private renderTicket = 0;
	private refreshTimer: number | null = null;
	private body: HTMLElement | null = null;
	private header: HTMLElement | null = null;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly plugin: SemanticAtlasPlugin,
	) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE_RELATED;
	}

	getDisplayText(): string {
		return this.plugin.t('related.title');
	}

	override getIcon(): string {
		return 'sparkles';
	}

	override getState(): Record<string, unknown> {
		return { ...super.getState(), ...this.state };
	}

	override async setState(state: unknown, result: ViewStateResult): Promise<void> {
		if (typeof state === 'object' && state !== null) {
			const saved = state as Partial<RelatedState>;
			this.state = {
				hideLinked: typeof saved.hideLinked === 'boolean' ? saved.hideLinked : this.state.hideLinked,
				showNoteContent: saved.showNoteContent === undefined ? this.state.showNoteContent : readRelatedVisibility(saved.showNoteContent),
				showBeginning: saved.showBeginning === undefined ? this.state.showBeginning : readRelatedVisibility(saved.showBeginning),
				scorePosition: readRelatedScorePosition(saved.scorePosition),
				filters: Object.fromEntries(Object.keys(EMPTY_FILTERS).map((key) => {
					const value = saved.filters && typeof saved.filters === 'object' ? saved.filters[key as keyof RelatedFilters] : '';
					return [key, typeof value === 'string' ? value.slice(0, 4000) : ''];
				})) as unknown as RelatedFilters,
			};
		}
		await super.setState(state, result);
		this.renderHeader();
		void this.render();
	}

	override async onOpen(): Promise<void> {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('semantic-atlas-related');
		this.header = contentEl.createDiv({ cls: 'semantic-atlas-toolbar' });
		const progress = new IndexProgress(contentEl.createDiv(), this.plugin.t);
		progress.update(this.plugin.index.getState());
		this.body = contentEl.createDiv({ cls: 'semantic-atlas-related-list' });
		this.current = this.app.workspace.getActiveFile()?.path ?? null;
		this.renderHeader();
		this.registerEvent(
			this.app.workspace.on('file-open', (file) => {
				if (this.paused || !file) return;
				if (this.current !== file.path) this.fullContentDisclosure.setAll(false);
				this.sourceTicket++;
				this.current = file.path;
				this.renderHeader();
				void this.render();
			}),
		);
		this.registerEvent(this.app.vault.on('rename', (file, oldPath) => this.moveCurrent(oldPath, file.path)));
		this.registerEvent(this.app.vault.on('delete', (file) => this.moveCurrent(file.path, null)));
		this.registerEvent(this.app.metadataCache.on('changed', () => {
			if (this.state.filters.includeProperties.trim() || this.state.filters.excludeProperties.trim()) this.scheduleRender();
		}));
		let lastPhase = this.plugin.index.getState().phase;
		let lastIndexed = this.current ? this.plugin.index.hasNote(this.current) : false;
		this.register(
			this.plugin.index.onChange((s: IndexState) => {
				progress.update(s);
				if (this.textSource && this.textSource.model !== this.plugin.index.model.id) {
					this.textSource = null;
					this.paused = false;
					this.current = this.app.workspace.getActiveFile()?.path ?? this.current;
					this.renderHeader();
					new Notice(this.plugin.t('related.selectionModelChanged'));
				}
				// Refresh when the phase changes or the active note gets indexed; not on every note.
				const indexed = this.current ? this.plugin.index.hasNote(this.current) : false;
				if (s.phase !== lastPhase || indexed !== lastIndexed) this.scheduleRender();
				lastPhase = s.phase;
				lastIndexed = indexed;
			}),
		);
		await this.render();
	}

	override async onClose(): Promise<void> {
		this.sourceTicket++;
		this.renderTicket++;
		if (this.refreshTimer !== null) window.clearTimeout(this.refreshTimer);
		if (this.filterTimer !== null) window.clearTimeout(this.filterTimer);
		this.body = null;
		this.header = null;
		await Promise.resolve();
	}

	/** Temporarily compare notes with the selected text instead of the whole active note. */
	async setSourceSelection(text: string, path: string): Promise<void> {
		const ticket = ++this.sourceTicket;
		const model = this.plugin.index.model.id;
		try {
			const vector = await this.plugin.index.embedText(text);
			if (ticket !== this.sourceTicket || !this.body) return;
			if (!this.app.vault.getFileByPath(path) || this.plugin.index.model.id !== model) {
				new Notice(this.plugin.t('related.selectionUnavailable'));
				return;
			}
			this.current = path;
			this.textSource = { text, vector, model };
			this.paused = true;
			this.renderHeader();
			await this.render();
		} catch (error) {
			if (ticket !== this.sourceTicket || !this.body) return;
			this.plugin.log.error('related notes from selection', error);
			new Notice(this.plugin.t('related.selectionUnavailable'));
		}
	}

	private moveCurrent(oldPath: string, newPath: string | null): void {
		const currentChanged = !!this.current && (this.current === oldPath || this.current.startsWith(`${oldPath}/`));
		if (!currentChanged) return;
		if (this.current && currentChanged) {
			this.current = newPath === null ? null : newPath + this.current.slice(oldPath.length);
		}
		this.refreshPreferences();
	}

	refreshPreferences(): void {
		this.renderHeader();
		void this.render();
	}

	private scheduleRender(): void {
		if (this.refreshTimer !== null) return;
		this.refreshTimer = window.setTimeout(() => {
			this.refreshTimer = null;
			void this.render();
		}, 1500);
	}

	private renderHeader(): void {
		const bar = this.header;
		if (!bar) return;
		const t = this.plugin.t;
		bar.empty();
		const options = bar.createEl('details', { cls: 'semantic-atlas-related-options' });
		options.open = this.optionsOpen;
		const summary = options.createEl('summary', { attr: { 'aria-label': t('related.options'), title: t('related.options') } });
		setIcon(summary, 'settings');
		options.addEventListener('toggle', () => { if (options.isConnected) this.optionsOpen = options.open; });
		const panel = options.createDiv({ cls: 'semantic-atlas-related-options-panel' });
		const label = panel.createEl('label', { cls: 'semantic-atlas-toggle' });
		const hide = label.createEl('input', { type: 'checkbox' });
		hide.checked = this.state.hideLinked;
		label.appendText(t('related.hideLinked'));
		hide.addEventListener('change', () => {
			this.state = { ...this.state, hideLinked: hide.checked };
			this.app.workspace.requestSaveLayout();
			void this.render();
		});
		const showContent = panel.createEl('label', { cls: 'semantic-atlas-toggle' });
		const show = showContent.createEl('input', { type: 'checkbox' });
		show.checked = this.state.showNoteContent;
		showContent.appendText(t('related.showContentControl'));
		show.addEventListener('change', () => {
			this.fullContentDisclosure.setAll(false);
			this.state = { ...this.state, showNoteContent: show.checked };
			this.app.workspace.requestSaveLayout();
			void this.render();
		});
		const beginningLabel = panel.createEl('label', { cls: 'semantic-atlas-toggle' });
		const beginning = beginningLabel.createEl('input', { type: 'checkbox' });
		beginning.checked = this.state.showBeginning;
		beginningLabel.appendText(t('related.showBeginning'));
		beginning.addEventListener('change', () => {
			this.state = { ...this.state, showBeginning: beginning.checked };
			this.app.workspace.requestSaveLayout();
			void this.render();
		});
		const scoreLabel = panel.createEl('label', { cls: 'semantic-atlas-related-score-setting' });
		scoreLabel.createSpan({ text: t('related.scorePosition') });
		const scorePosition = scoreLabel.createEl('select', { attr: { 'aria-label': t('related.scorePosition') } });
		for (const position of ['left', 'right', 'above', 'below'] as const) {
			scorePosition.createEl('option', { value: position, text: t(`related.scorePosition.${position}`) });
		}
		scorePosition.value = this.state.scorePosition;
		scorePosition.addEventListener('change', () => {
			this.state = { ...this.state, scorePosition: readRelatedScorePosition(scorePosition.value) };
			this.app.workspace.requestSaveLayout();
			void this.render();
		});
		const filters = panel.createEl('details', { cls: 'semantic-atlas-related-filters' });
		filters.open = this.filtersOpen;
		filters.createEl('summary', { text: t('related.filters') });
		filters.addEventListener('toggle', () => { this.filtersOpen = filters.open; });
		filters.createEl('p', { cls: 'semantic-atlas-hint', text: t('related.filtersHelp') });
		for (const key of ['includePaths', 'excludePaths', 'includeProperties', 'excludeProperties'] as const) {
			const field = filters.createEl('label');
			field.createDiv({ text: t(`related.${key}`) });
			const input = field.createEl('textarea', { attr: { rows: '2', 'aria-label': t(`related.${key}`) } });
			input.value = this.state.filters[key];
			input.addEventListener('input', () => {
				this.state.filters[key] = input.value.slice(0, 4000);
				this.app.workspace.requestSaveLayout();
				if (this.filterTimer !== null) window.clearTimeout(this.filterTimer);
				this.filterTimer = window.setTimeout(() => { this.filterTimer = null; void this.render(); }, 350);
			});
		}
		for (const [open, icon, key] of [[false, 'chevrons-down-up', 'related.collapseAll'], [true, 'chevrons-up-down', 'related.expandAll']] as const) {
			const label = t(key);
			const button = bar.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': label, title: label } });
			setIcon(button, icon);
			button.addEventListener('click', () => {
				this.disclosure.setAll(open);
				if (this.state.showNoteContent) {
					this.fullContentDisclosure.setAll(open);
					for (const details of this.body?.querySelectorAll<HTMLDetailsElement>('[data-related-full-content]') ?? []) details.open = open;
				}
				this.updateDisclosure();
			});
		}
		const pause = bar.createEl('button', { cls: 'clickable-icon' });
		const showPause = (): void => {
			pause.empty();
			setIcon(pause, this.paused ? 'play' : 'pause');
			pause.setAttribute('aria-label', t(this.paused ? 'related.resume' : 'related.pause'));
		};
		showPause();
		pause.addEventListener('click', () => {
			this.sourceTicket++;
			this.paused = !this.paused;
			showPause();
			if (!this.paused) {
				this.textSource = null;
				this.current = this.app.workspace.getActiveFile()?.path ?? this.current;
				this.renderHeader();
				void this.render();
			}
		});
		const copy = bar.createEl('button', { cls: 'clickable-icon' });
		setIcon(copy, 'copy');
		copy.setAttribute('aria-label', t('related.copyLinks'));
		copy.addEventListener('click', () => void this.copyLinks());
		const hidden = this.textSource ? 0 : this.plugin.settings.relatedPreferences.filter((entry) => entry.source === this.current && entry.kind === 'hidden').length;
		if (hidden > 0) {
			const restore = bar.createEl('button', { text: t('related.unhideAll', { count: hidden }) });
			restore.setAttribute('data-unhide-all', '');
			restore.addEventListener('click', () => {
				this.plugin.setRelatedPreferences(this.plugin.settings.relatedPreferences.filter((entry) => entry.source !== this.current || entry.kind !== 'hidden'));
			});
		}
	}

	private updateDisclosure(): void {
		for (const item of this.body?.querySelectorAll<HTMLElement>('[data-related-item]') ?? []) {
			const id = item.dataset.relatedItem;
			const note = item.dataset.relatedName;
			const button = item.querySelector<HTMLButtonElement>('[data-related-toggle]');
			const content = item.querySelector<HTMLElement>('[data-related-body]');
			if (!id || !note || !button || !content) continue;
			const open = this.disclosure.isOpen(id);
			content.hidden = !open;
			button.empty();
			setIcon(button, open ? 'chevron-down' : 'chevron-right');
			const label = this.plugin.t(open ? 'related.collapseNote' : 'related.expandNote', { note });
			button.setAttribute('aria-label', label);
			button.setAttribute('title', label);
			button.setAttribute('aria-expanded', String(open));
		}
	}

	private updatePreference(source: string, target: string, kind: RelatedPreferenceKind | null): void {
		if (!this.plugin.setRelatedPreferences(setRelatedPreference(this.plugin.settings.relatedPreferences, source, target, kind))) return;
		void this.render().then(() => {
			if (this.current !== source) return;
			if (kind === 'hidden') this.header?.querySelector<HTMLButtonElement>('[data-unhide-all]')?.focus();
			else {
				const button = [...(this.body?.querySelectorAll<HTMLButtonElement>('[data-pin-target]') ?? [])]
					.find((element) => element.dataset.pinTarget === target);
				button?.focus();
			}
		});
	}

	private hits(): NoteHit[] {
		if (!this.current) return [];
		const source = this.current;
		const filters = compileRelatedFilters(this.state.filters);
		const needsMetadata = filters.includeProperties.length > 0 || filters.excludeProperties.length > 0;
		const hasFilters = needsMetadata || filters.includePaths.length > 0 || filters.excludePaths.length > 0;
		const allowed = (id: string): boolean => {
			const file = needsMetadata ? this.app.vault.getFileByPath(id) : null;
			const metadata = file ? this.app.metadataCache.getFileCache(file)?.frontmatter : undefined;
			return matchesRelatedFilters(filters, id, metadata);
		};
		const keep = hasFilters ? allowed : undefined;
		if (this.textSource) {
			const linked = new Set<string>();
			if (this.state.hideLinked) {
				const resolved = this.app.metadataCache.resolvedLinks;
				for (const target of Object.keys(resolved[source] ?? {})) linked.add(target);
				for (const [other, targets] of Object.entries(resolved)) if (source in targets) linked.add(other);
			}
			return this.plugin.index.relatedFromVector(this.textSource.vector, source, RESULTS + linked.size, keep)
				.filter((hit) => !linked.has(hit.id)).slice(0, RESULTS);
		}
		const preferences = this.plugin.settings.relatedPreferences.filter((entry) => entry.source === source);
		const hidden = new Set(preferences.filter((entry) => entry.kind === 'hidden').map((entry) => entry.target));
		const pinnedIds = preferences.filter((entry) => entry.kind === 'pinned').map((entry) => entry.target);
		const pinned = pinnedIds.filter((id) => !keep || keep(id)).map((id) => this.plugin.index.relatedPair(source, id)).filter((hit): hit is NoteHit => hit !== null);
		const linked = new Set<string>();
		if (this.state.hideLinked) {
			const resolved = this.app.metadataCache.resolvedLinks;
			for (const target of Object.keys(resolved[this.current] ?? {})) linked.add(target);
			for (const [source, targets] of Object.entries(resolved)) if (this.current in targets) linked.add(source);
		}
		const ranked = this.plugin.index.related(source, RESULTS + linked.size + hidden.size + pinned.length, keep);
		return selectRelatedHits(ranked, pinned, hidden, linked, RESULTS);
	}

	private async copyLinks(): Promise<void> {
		if (!this.current) return;
		const links = this.hits().flatMap((hit) => {
			const file = this.app.vault.getFileByPath(hit.id);
			if (!(file instanceof TFile)) return [];
			return [`- ${this.app.fileManager.generateMarkdownLink(file, this.current ?? '', passageSubpathForFile(this.app, file, hit.passage?.headings))}`];
		});
		await navigator.clipboard.writeText(links.join('\n'));
		new Notice(this.plugin.t('related.copied', { count: links.length }));
	}

	private async render(): Promise<void> {
		const body = this.body;
		if (!body) return;
		const ticket = ++this.renderTicket;
		const t = this.plugin.t;
		const index = this.plugin.index;
		const state = index.getState();
		body.empty();

		if (state.phase === 'off' || state.phase === 'no-model' || state.phase === 'error') {
			body.createEl('p', { cls: 'semantic-atlas-message', text: state.phase === 'error' ? t('index.error', { message: state.message }) : t('related.setUp') });
			const button = body.createEl('button', { text: t('related.setUpButton'), cls: 'mod-cta' });
			button.addEventListener('click', () => void this.plugin.setUpIndex());
			return;
		}
		if (!this.current) {
			body.createEl('p', { cls: 'semantic-atlas-message', text: t('related.noActive') });
			return;
		}
		if (!this.textSource && !index.hasNote(this.current)) {
			body.createEl('p', { cls: 'semantic-atlas-message', text: t('related.notIndexed') });
			return;
		}
		const source = this.current;
		const hits = this.hits();
		if (this.textSource) body.createEl('p', { cls: 'semantic-atlas-message', text: t('related.selectionSource', { text: this.textSource.text.slice(0, 120) }) });
		const list = body.createEl('ol', { cls: 'semantic-atlas-related-items' });
		body.createEl('p', { cls: 'semantic-atlas-hint', text: t('related.dragHint') });
		for (const hit of hits) {
			const file = this.app.vault.getFileByPath(hit.id);
			if (!(file instanceof TFile)) continue;
			const item = list.createEl('li', { cls: 'semantic-atlas-related-item' });
			item.dataset.relatedItem = hit.id;
			item.dataset.relatedName = file.basename;
			const row = item.createDiv({ cls: 'semantic-atlas-related-row' });
			const toggle = row.createEl('button', { cls: 'clickable-icon', attr: { 'data-related-toggle': '' } });
			toggle.addEventListener('click', () => { this.disclosure.toggle(hit.id); this.updateDisclosure(); });
			const titleAndScore = row.createDiv({ cls: 'semantic-atlas-related-title-score' });
			titleAndScore.dataset.scorePosition = this.state.scorePosition;
			const title = titleAndScore.createEl('a', { cls: 'internal-link semantic-atlas-related-title', text: file.basename, href: '#' });
			title.setAttribute('title', file.basename);
			bindNoteHover(this.app, title, file.path, hit.passage?.headings);
			title.draggable = true;
			title.setAttribute('data-href', file.path);
			title.addEventListener('click', (e) => {
				e.preventDefault();
				void this.app.workspace.getLeaf(e.ctrlKey || e.metaKey ? 'tab' : false).openFile(file);
			});
			title.addEventListener('dragstart', (e) => {
				e.dataTransfer?.setData('text/plain', this.app.fileManager.generateMarkdownLink(file, source, passageSubpathForFile(this.app, file, hit.passage?.headings)));
			});
			renderRelatedScore(titleAndScore, hit.score);
			const kinds = row.createSpan({ cls: 'semantic-atlas-related-kinds', attr: { role: 'group', 'aria-label': t('related.linkKinds') } });
			for (const kind of relatedLinkKinds(this.app.metadataCache.resolvedLinks, source, hit.id)) {
				const label = t(`related.link.${kind}`);
				const icon = kinds.createSpan({ attr: { role: 'img', 'aria-label': label, title: label } });
				setIcon(icon, kind === 'semantic' ? 'sparkles' : kind === 'incoming' ? 'arrow-down-left' : 'arrow-up-right');
			}
			if (!this.textSource) {
				const isPinned = this.plugin.settings.relatedPreferences.some((entry) => entry.source === source && entry.target === hit.id && entry.kind === 'pinned');
				const pinLabel = t(isPinned ? 'related.unpin' : 'related.pin', { note: file.basename });
				const pin = row.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': pinLabel, title: pinLabel, 'aria-pressed': String(isPinned) } });
				pin.dataset.pinTarget = hit.id;
				setIcon(pin, isPinned ? 'pin-off' : 'pin');
				pin.addEventListener('click', () => this.updatePreference(source, hit.id, isPinned ? null : 'pinned'));
				const hideLabel = t('related.hideResult', { note: file.basename });
				const hideButton = row.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': hideLabel, title: hideLabel } });
				setIcon(hideButton, 'eye-off');
				hideButton.addEventListener('click', () => this.updatePreference(source, hit.id, 'hidden'));
			}
			const content = item.createDiv({ cls: 'semantic-atlas-related-result', attr: { 'data-related-body': '' } });
			this.updateDisclosure();
			if (hit.passage) {
				const excerpt = content.createDiv({ cls: 'semantic-atlas-related-excerpt' });
				if (hit.passage.headings.length > 0) excerpt.createDiv({ cls: 'semantic-atlas-suggestion-path', text: hit.passage.headings.join(' › ') });
				const text = await index.passageText(hit.id, hit.passage, 220);
				if (ticket !== this.renderTicket) return;
				excerpt.createDiv({ text });
			}
			if (this.state.showBeginning) {
				try {
					const text = await this.app.vault.cachedRead(file);
					if (ticket !== this.renderTicket || !this.body || this.app.vault.getFileByPath(file.path) !== file) return;
					const preview = content.createDiv({ cls: 'semantic-atlas-related-beginning' });
					preview.createDiv({ cls: 'semantic-atlas-hint', text: t('related.beginning') });
					preview.createDiv({ text: relatedBeginning(text, 240) || t('related.emptyBeginning') });
				} catch (error) {
					this.plugin.log.error('read related note beginning', error);
					if (ticket !== this.renderTicket || !this.body) return;
					content.createEl('p', { cls: 'semantic-atlas-message', text: t('related.contentError') });
				}
			}
			if (!this.state.showNoteContent) continue;
			const details = content.createEl('details', { attr: { 'data-related-full-content': '' } });
			details.createEl('summary', { text: t('related.showContent') });
			details.addEventListener('toggle', () => {
				if (ticket !== this.renderTicket || !this.body) return;
				this.fullContentDisclosure.set(hit.id, details.open);
				if (!details.open || details.dataset.loaded === 'true' || details.dataset.loading === 'true') return;
				details.dataset.loading = 'true';
				void this.app.vault.cachedRead(file).then((content) => {
					if (ticket !== this.renderTicket || !this.body || this.app.vault.getFileByPath(file.path) !== file) return;
					details.createEl('pre', { cls: 'semantic-atlas-related-content', text: content });
					details.dataset.loaded = 'true';
				}).catch((error: unknown) => {
					this.plugin.log.error('read related note', error);
					if (ticket === this.renderTicket && this.body) new Notice(t('related.contentError'));
				}).finally(() => { delete details.dataset.loading; });
			});
			details.open = this.fullContentDisclosure.isOpen(hit.id);
		}
		if (list.childElementCount === 0) body.createEl('p', { cls: 'semantic-atlas-message', text: t('related.empty') });
	}
}
