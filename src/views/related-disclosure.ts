/** Additional note content is opt-in, including when restoring an older workspace. */
export const readRelatedVisibility = (value: unknown): boolean => value === true;

/** Expanded result bodies, with a default for results rendered after a bulk action. */
export class RelatedDisclosure {
	private readonly overrides = new Map<string, boolean>();
	constructor(private defaultOpen = true) {}

	isOpen(id: string): boolean { return this.overrides.get(id) ?? this.defaultOpen; }
	set(id: string, open: boolean): void { this.overrides.set(id, open); }
	toggle(id: string): void { this.set(id, !this.isOpen(id)); }
	setAll(open: boolean): void { this.defaultOpen = open; this.overrides.clear(); }
}
