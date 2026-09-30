# SC2006 Lab 1 Visual Style

Use this reference for every SC2006 Lab 2 Excalidraw diagram. The canonical template is `lab1/use-case-diagram.excalidraw`. For the Lab 2 use-case model, copy and edit that file directly rather than recreating its appearance.

Lecture notation remains authoritative for UML meaning. This reference controls only the shared visual language.

## Canonical constants

- Canvas: white (`#ffffff`), with no decorative texture or coloured page background.
- Font: Excalidraw `fontFamily: 2` throughout. Do not mix in Architect or code-style monospace fonts.
- Roughness: `0` for every shape and connector.
- Standard stroke: `1.5`; use solid strokes for classes, actors, system boundaries, states, and ordinary associations.
- Text: primary `#0f172a`; structural lines and secondary text `#334155` or `#475569`.
- Fill style: `solid`; opacity `100`.
- Existing/default item fill: white.
- Expanded or approved scope: pale green `#e8f4e9` with green stroke/text `#247044`.
- Internal/helper item: pale blue `#e7eefb` with slate stroke.
- Core or decision emphasis: pale yellow `#fff4ce` with slate or restrained amber stroke.
- Use additional colours only when they carry a stable UML role and remain equally pale.

## Composition

- Centre the main title and subtitle over the diagram, as in the Lab 1 master.
- Prefer one clear system boundary or a small number of unfilled grouping containers. Do not add dark numbered badges, infographic cards, evidence callouts, or decorative headers to formal UML deliverables.
- Keep at least 60–100 px between nodes. Increase the canvas or move neighbours instead of shrinking text.
- Use straight associations and short orthogonal routes. Curved, bowed, Bézier, and hand-drawn connector paths are prohibited. Long routes should travel around the outside of the model before entering their target; do not run them through unrelated nodes or labels.
- Use centred labels inside ellipses, class compartments, and state rectangles. Check every line of text at the rendered export size.
- Titles may be 30–34 px; section headings 22–25 px; node labels 18–24 px; annotations 16–18 px. Preserve the hierarchy visible in the Lab 1 master.

## Diagram-specific application

### Use-case model

- Reuse the complete Lab 1 master, preserving its actors, system boundary, ellipses, legend, palette, title treatment, and existing relationships.
- Add only requirements or associations missing from Lab 2. Do not replace it with a story map, timeline, or alternate overview.
- Keep actors outside the system boundary. Avoid actor duplication; route a long association outside the system boundary when necessary.

### Boundary-control-entity analysis

- Retain the lecture graphical stereotype signs, but render them with the Lab 1 clean stroke, sans-serif font, and pale role colours.
- Use unfilled or white grouping panels only when a use-case band needs separation. Do not use numbered dark badges.

### Conceptual/class model

- Use clean rectangular class compartments, 1.5 px strokes, sans-serif text, white or pale semantic fills, and plain UML associations.
- Keep association names and endpoint multiplicities separate and unobstructed.

### Dialog map

- Use clean rounded states, thin navy/slate transitions, restrained pale fills by role, and the same centred title treatment.
- Preserve lecture event/guard/action notation. Colour must not replace state-machine notation.

## Validation

Render each authoritative master and inspect the full view plus focused crops. Reject the render if text touches a border, connectors cross unrelated symbols, labels sit on lines, or a diagram no longer looks like it belongs beside the Lab 1 use-case master.
