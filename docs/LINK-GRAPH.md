# Link graph

The link graph shows the explicit links between your notes, laid out by a force simulation: linked notes pull together, and every note pushes the others away.

![Link graph coloured by semantic cluster](screenshots/desktop/link-graph.png)

## Open it

| Command | Opens |
|---|---|
| **Open link graph** | The whole vault, in a new tab |
| **Open local link graph** | The notes around the active note, in the right sidebar. It follows the note you open. |

No shortcut is assigned by default. You can set one in **Settings → Hotkeys**.

When you switch from an editor or another Semantic Atlas graph, the current note is selected. In a local link graph, double-clicking a note already open in an editor switches to the global link graph and selects it; otherwise it opens the note. If the current filter hides the note, the view shows a notice.

## Controls

Select the gear in the graph to open its **Filters**, **Groups**, **Display** and **Forces**. The panel floats over the graph and remains available when the graph is expanded. **Restore graph defaults** resets this view's controls.

- **Filter by name, path or tag** matches a file name or path without regard to case. `tag:work` or `tag:#work` instead matches notes tagged `#work` or a nested tag such as `#work/project`, including tags in front matter. Attachment files have no tags and are excluded by a tag filter. Other Obsidian search operators and file contents are not searched.
- **Hide unlinked notes** hides notes with no displayed explicit links after filtering; enabled link layers and visible unresolved notes count. In a local graph, filtering out the current note leaves the graph empty and displays a message.
- **Local graph**: shows only notes within **Depth** links (1 to 5) of the active note. Choose whether to follow incoming links, outgoing links or both; **Links between neighbors** adds links between the resulting neighbors. The default follows both directions and hides links between neighbors.
- **Show notes not created yet**: draws the targets of links to notes that do not exist yet as hollow "ghost" notes.
- **Show attachments** (off by default): includes files other than Markdown notes, including unlinked files, and their links from notes. Their filenames include the extension. Open one from the graph or table as you would a note; the local graph and the orphan filter also include them.
- **Show tags** (off by default) adds nodes for tags and links them to the notes carrying each tag. Select a tag to highlight its notes. Tag links follow the ordinary-links layer and count in the visible graph.
- **Colour by**: cluster (default), theme, folder, main tag, role, bridge, isolation, precursor, recent activity, date, relevance to interest axes (when configured), or page rank. Cluster colours appear after semantic analysis; notes outside it and ghost notes keep the theme colour. With other variables, missing values are grey and identified in the legend and table.
- **Custom colour groups** are optional and initially empty. Add a name/path substring or `tag:` query and a colour; the first matching group overrides the selected base colour. They use the same matching rules as the filter, and an empty search is inactive. The legend distinguishes base colours before overrides from the custom groups.
- **Size by**: links (default), page rank, cluster centrality, recent activity or fixed size. For non-default sizes, the table gives the selected values, including missing values. See the [explorer guide](EXPLORER.md#map) for the variables.
- **Node size**: a factor applied to every node, from ×0.25 to ×4 (×1 by default), whatever the size variable; the notes do not move. Each graph view keeps its own, so the local graph in the sidebar can use larger or smaller nodes than the global graph.
- **Display**: by default only the focused, selected and hovered note names are shown. **Show all note names** also shows other names when they fit without overlaps; the text fade threshold can make them fade when zooming out. Arrows can be hidden and link thickness adjusted independently.
- **Layout**: choose forces or the deterministic radial layout. The latter groups notes by their first folder, uses no physics simulation, and yields the same positions for the same visible paths and focus regardless of their input order. Changing the visible notes can change positions. Dragging the background pans; nodes cannot be dragged in this mode.
- **Animate by creation date** progressively reveals the currently filtered files over ten seconds, using Obsidian's file creation timestamps. Stop it to restore all files. File system creation dates can change when files are copied; this is a visual replay, not an edit to the vault.
- The legend shows the displayed colour categories or numerical scale. Changing colours or sizes preserves the camera and selection without restarting the layout. The graph remains usable without an index, although other variables may be unavailable until analysis is ready.
- **Links**, **Embeds** and **Properties**: choose which types of resolved links are shown and used by the layout and local neighbourhood. All three are on by default. Ghost notes are controlled separately.
- **Semantic neighbours** and **Suggested links**: independently add overlays from the local analysis (both off by default). Choose 1, 3, 5, 10 or 15 neighbours per note (default 3) and at most 10, 25, 50, 100 or 200 suggestions (default 50). The neighbour relation is shown in both directions. Existing links are not suggested. **Review suggestions** opens the explorer's panel to link, reject or ignore them.
- Overlays do not change the layout, local neighbourhood or explicit-link counts. Each has a separate accessible table column; toggling them keeps the camera and selection.
- **Forces**: adjust the centre (default 0.05), repulsion (30), link springs (1) and link length (30). Releasing a slider restarts the layout; **Reset** restores these defaults. The camera and selection are kept.
- The buttons on the graph zoom in and out, show all notes, or expand the graph over the Obsidian window. Exit with the button or Escape; the table and other controls return when the graph is closed.
- The view remembers these choices, even after a restart.

## Reading the graph

| Element | Meaning |
|---|---|
| Solid line | Link (`[[note]]` or `[text](note.md)`) |
| Dashed line | Embed (`![[note]]`) |
| Dotted line | Link in a property (front matter) |
| Dash-dotted line, hollow node | Link to a note that does not exist yet |
| Short-spaced dots, no arrow | Semantic-neighbour overlay |
| Long-short-short dashes, no arrow | Suggested-link overlay |
| Arrowhead | Direction of an explicit link |
| Larger node | Higher value of the selected size variable (links by default) |
| Ring | Selected note, or the note the local graph is centred on |

The status line under the graph counts the notes, the links and the unresolved links. A table lists every note with its links and, when applicable, cluster and selected colour and size values. The table gives the same information as the drawing for keyboard and screen-reader users. It is hidden by default in local graphs; enable **Show links between notes** in **Display** to show it. Global graphs show it by default. The choice is saved with the view.

## Interaction

| Action | Mouse or touch | Keyboard (graph focused) |
|---|---|---|
| Select a note and highlight its neighbours | Click | `j` / `k`: previous / next note |
| Open a note | Double-click | Enter, or a button in the table |
| Move a note | Drag it (hold Shift to keep it in place) | — |
| Pan | Drag the background | Arrow keys |
| Zoom | Wheel, pinch or the zoom buttons | `+` / `-`; `0` shows everything |
| Expand or restore the graph | Expand / exit button | Escape restores the view |
| Clear the selection | — | Escape |

From a tab, notes open in a new tab; from the sidebar, they open in the main area. Opening a ghost note creates it, as clicking an unresolved link does: only that explicit action changes your vault.

The previous and next keys can be changed in the plugin's **Graph navigation** settings. They apply when a graph or map canvas is focused; 3D flight keys are reserved.

## Details

- **Source of the links**: Obsidian's metadata cache (links, embeds and front-matter links). The plugin does not parse your Markdown itself. Two links from one note to another with the same kind and syntax count as one edge, with their number of occurrences.
- **Attachments**: when hidden, links to images, PDF files and other non-Markdown files are omitted, not treated as unresolved links. Attachments are not assigned semantic clusters.
- **Tags**: the `tag:` filter, custom groups and optional tag nodes use Obsidian's cached tags.
- **Updates**: the graph is rebuilt a second after Obsidian has finished resolving the links of a change.
- **Theme**: colours come from the theme, through the `--graph-node`, `--graph-line`, `--graph-text` and `--interactive-accent` variables, and are re-read when the theme changes.
- **Reduced motion**: with your system's reduced-motion setting, the layout is computed out of sight and only the final state is drawn. Otherwise the animation stops as soon as the layout is stable, and nothing runs at rest.
- **Engine**: the layout is computed by the Semantic Atlas engine (Rust compiled to WebAssembly), embedded in the plugin. Nothing is downloaded.

## Tested

In Obsidian 1.15.1 (desktop, Linux) on a generated test vault: global and local graphs, ghost notes, saved view state, light and dark themes, sidebar and main area, reloading the plugin (nothing left behind), with no console error. On a Pixel 10 (Android 17), the global graph, cluster colours, style changes and expanded view were checked with a shared index. Two-finger zoom in and out and sequential finger release were checked with injected touch events, not manual gestures. Other mobile touch interactions, local graphs, popout windows and large vaults remain untested.

## Limits of this version

- The drawing is Canvas 2D and the simulation runs in the interface thread. That suits a few thousand notes; larger vaults will get WebGL and a worker.
- The link graph does not yet offer semantic springs, cluster cohesion or projection anchoring.
- Filtering and custom groups support names, paths and `tag:` queries, not the complete Obsidian search language.
- There is no long-press pinning on touch screens.

## Property names and provenance

The link graph can filter the **Properties** layer by any frontmatter property name found in this vault. Choose **All properties** to keep the default behaviour. The filter applies to property links only: ordinary links and embeds remain controlled by their own layer toggles, and semantic neighbours and suggested links remain separate overlays. A filtered-out explicit link is never treated as a new suggestion merely because it is hidden by the property filter.

Open **Property link details** in the graph options to inspect each visible property link as source → property → target. The original property path is shown for list items and nested fields, and a count indicates repeated references. The list follows the name/path/tag filter, the property layer and, in a local graph, its neighbourhood and depth; it displays up to 100 rows at a time. Missing targets are included only when unresolved links are enabled. Open a source or existing target by selecting its path. This view does not change notes.

Property names come from Obsidian's metadata cache; array positions are grouped under their top-level property. Keys containing dots can be ambiguous when a vault also has nested keys with the same spelling; the longest matching top-level key is used and the cached path remains visible. Only actual internal links detected by Obsidian are relations. Plain text, numbers and external URLs are not converted into note nodes. The feature makes no assumptions about the meaning of any property and does not infer a SKOS relation.
