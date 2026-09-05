# Lab #1 — Requirements Elicitation

**Project:** TuitionFinder SG
**Course:** SC2006 Software Engineering
**Submission:** this folder, to the team GitHub repository, before Lab #2 begins.

---

## What the product is

A **travel-feasibility matcher for tuition centres**, not a searchable directory.

For a selected Child Profile, TuitionFinder SG matches academic level and subject with
the parent's budget, acceptable weekly lesson time slots and preferred Singapore
regions. A parent may optionally enter the child's exact starting location to add a
travel-time limit. Non-matching centres receive one clear reason instead of disappearing
silently from the results.

---

## Deliverables in this folder

| # | Manual ref | Deliverable | File |
|---|---|---|---|
| 1 | §3.2, §4 | Functional and non-functional requirements | [`01-requirements-specification.md`](01-requirements-specification.md) |
| 2 | §3.2.4 | Data dictionary | [`02-data-dictionary.md`](02-data-dictionary.md) |
| 3 | §3.3 | Use case model — descriptions | [`03-use-case-model.md`](03-use-case-model.md) |
| 3 | §3.3.1 | Use case model — diagram (editable) | [`use-case-diagram.excalidraw`](use-case-diagram.excalidraw) |
| 3 | §3.3.1 | Use case model — diagram (image, for §3.5 upload) | [`use-case-diagram.png`](use-case-diagram.png) · [`.svg`](use-case-diagram.svg) |
| 4 | §3.4 | UI mockups — eight screens | [`ui-mockups/`](ui-mockups/) |
| 5 | §3.5 | AI critique report | **Not yet produced — see below** |

---

## Reading order

1. **`01-requirements-specification.md`** — start here. §4 states the feasibility rule,
   which is the whole product in five lines of arithmetic.
2. **`02-data-dictionary.md`** — every term used anywhere in this folder, defined once.
3. **`03-use-case-model.md`** — the use cases, their flows, and the `«include»` and
   generalisation relationships.
4. **`use-case-diagram.png`** — the same model as a picture.
5. **`ui-mockups/index.html`** — open in a browser for the eight screens side by side.

---

## Editing the use case diagram

`use-case-diagram.excalidraw` opens at [excalidraw.com](https://excalidraw.com) via
**File → Open**. After editing, export a PNG at 2× (**File → Export image**, "Only
selected" off, scale 2×) over `use-case-diagram.png` so the image and the editable
source stay in step.

The PNG and SVG currently in this folder are generated from
`use-case-diagram.excalidraw`'s layout, so the two are identical today.

---

## Still outstanding for Lab #1

- [ ] **Team name and team leader** (Manual §3.1.2). The leader must ask the lab
      technician to create the team GitHub folder.
- [ ] **Team Registration Form** (§3.1.3), by the end of the Lab #1 session.
- [ ] **Deliverable 5 — the AI critique report** (§3.5). **Do this last.** The manual
      requires the files uploaded to the AI to match the files submitted here, so any
      further edits to the requirements or the diagram must be finished first. Upload
      `use-case-diagram.png` together with `01-requirements-specification.md`, using the
      prompt in §3.5.1, then write up: (1) the prompt and the AI's response, (2) a quoted
      aspect of the critique, (3) a few sentences justifying why that aspect was chosen.
- [ ] **Push to the team repository under `lab1/`** before Lab #2 begins.

## Carried forward

- **A-05 — the highest open risk.** No public data source supplies a centre's levels
  offered, subjects offered, session timetable or monthly fee. The prototype will run on
  a curated or synthetic dataset of roughly 30 centres across 2–3 planning areas.
  **Source and ownership to be assigned by Lab #3.** A matcher with no offering data has
  nothing to match. If the data is synthetic, say so at the Lab #5 demonstration.
- **Routing Provider undecided**, deliberately. Lab #2 §3.4.1 does not require a
  technology commitment at this stage; NFR-4.3 keeps the provider substitutable.
