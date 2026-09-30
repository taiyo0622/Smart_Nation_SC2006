# SC2006 Lecture-Aligned UML Notes

These notes apply to the SC2006 Lab 2 deliverables. The authority order is:

1. supplied lecture examples;
2. Lab 2 manual and requirements;
3. generic Excalidraw layout and styling guidance.

Use the lecture notation even when a generic architecture or infographic treatment might look more decorative. Use the rest of the Excalidraw skill to make that notation spacious, aligned, readable, and cleanly rendered.

## Conceptual model / entity class diagram

- Use ordinary UML class rectangles with a class-name compartment and an attribute compartment. Include operations only when required by the deliverable.
- Show stable domain structure, not screen navigation or processing order.
- Use plain solid associations. Add arrowheads only for a UML relationship whose direction or kind is intentionally being stated.
- Put multiplicity beside each association end, adjacent to the class it qualifies. The lecture examples favour `1` and `*`; introduce `0..1` or ranges only where optionality is essential to the requirements.
- Never combine endpoint multiplicities into a connector label such as `1 ↔ 0..1`.
- Keep connectors straight or orthogonal and move classes to eliminate crossings. A relationship name may sit near the middle, separate from both multiplicities.

## Analysis UML / boundary-control-entity classes

Use the graphical stereotype signs shown in the lecture, with the class name below each sign:

- **Boundary:** a circle with a short horizontal line to its left ending in a vertical bar. It represents interaction between an actor and the system.
- **Control:** a circle with a small arrow entering/touching the upper-left of the circle. It represents logic that realizes a use case.
- **Entity:** a circle resting on a horizontal baseline. It represents information tracked by the system.

The graphical signs are the primary notation. Do not replace them with coloured rectangles containing only `<<boundary>>`, `<<control>>`, or `<<entity>>`. A compact legend may repeat the words, but the diagram nodes must retain the signs.

Follow the lecture's responsibility orientation:

`actor or boundary → control → entity or boundary`

- Actors interact with boundary classes.
- Boundary classes call controls; they do not own business rules or stored domain state.
- Controls coordinate the use case and read or update entities.
- Entities hold durable domain information and must not initiate UI interactions.
- A control may signal a boundary where the use case requires an output or device/UI update.

Represent collaborations as dashed, directed usage dependencies. Label each with a concrete lecture-style stereotype such as `<<call>>`, `<<read>>`, `<<update>>`, `<<create>>`, or `<<signal>>`. Keep the label near the connector and do not place multiplicities on these dependencies.

Organize a large analysis diagram into separate use-case bands or panels. Within every band, keep the same left-to-right responsibility order—boundary, then control, then entity/output boundary. Do not use architecture swimlanes, database cylinders, API boxes, provider panels, or implementation-layer terminology unless the lecture deliverable explicitly asks for them.

## Dynamic model / dialog map

- Treat the deliverable as a UML state-machine view of UI navigation.
- Use rounded state rectangles for UI screens/windows, a filled start node, and a bullseye final node only where navigation truly terminates.
- Label transitions as `event(arguments) [guard] / action`, omitting only parts that are genuinely absent.
- Use direct arrows for the primary path. Show Back or Cancel as a short reverse arrow or an orthogonal return path outside the state boxes.
- A self-loop is valid only when an event leaves the same UI state active. Avoid large decorative loop arrows.
- Use a composite rounded state only for a meaningful nested subflow.
- Do not use decision diamonds as screen states, timeline dots, or evidence/architecture panels.

## Use case model

- Keep actors outside the system boundary and use cases as ellipses inside it.
- Actor/use-case associations are plain solid lines. Use dashed directed dependencies for `<<include>>` and `<<extend>>`, with the arrow direction matching UML semantics.
- Prefer one legible system boundary and several well-spaced functional groupings over duplicated actors or crossing connectors.

## Render and review checklist

- **Connector geometry is a hard rule:** do not use curved, bowed, Bézier, or hand-drawn relationship lines in any SC2006 diagram. Use one straight segment or a sequence of horizontal and vertical segments. Rounded corners on UI state rectangles are still permitted; this restriction applies to connectors.
- Match the canonical Lab 1 use-case diagram: use `roughness: 0`, `fontFamily: 2` (clean sans-serif), and `strokeWidth: 1.5` unless a UML symbol needs a slightly stronger emphasis.
- Use at most four restrained accent colours; colour distinguishes responsibility but never replaces notation.
- Leave at least 60–100 px between nodes and more between use-case bands.
- For a labelled connector, make the clear gap between adjacent nodes at least the rendered label width plus 40 px. The visible label bounds must not touch or enter either node, even if the connector itself passes behind the label.
- Keep class attributes and operations at least 14 px from every class border. Widen the class and then move neighbouring classes and associations; do not solve overflow by shrinking the font.
- Place multiplicities outside the class rectangle with a small visible gap. They may be adjacent to an association endpoint, but their glyphs must not sit on the class border.
- Route dependencies orthogonally where needed and ensure labels do not touch lines or symbols.
- Render the complete Excalidraw file, inspect it at overview size and at readable zoom, and fix overlaps, clipped text, crossings, ambiguous arrowheads, and excess whitespace.
- When embedding into a document, create focused crops from the same authoritative master rather than maintaining divergent diagrams.
