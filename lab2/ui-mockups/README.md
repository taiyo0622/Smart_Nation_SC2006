# TuitionFinder SG low-fidelity mockups

Eight standalone 1440×900 SVG wireframes and a self-contained gallery page for the NTU SC2006 Lab 1 deliverable. Content is grounded in `_source/TuitionFinder_SG_SRS.txt` and `_source/TuitionFinder_SG_Use_Cases.txt`.

## Traceability

| Screen | Purpose | Use case | Functional requirements |
|---|---|---|---|
| `screen-01-map-browse.svg` | Browse/search centres on a map, including no-results and Places Provider recovery | UC-03 | 3.1–3.10 |
| `screen-02-centre-details.svg` | View live place data and project dataset offerings | UC-04; UC-08 extension action | 4.1–4.7; 8.1 |
| `screen-03-register-login.svg` | Register/log in through an external provider without local password collection | UC-01, UC-02 | 1.1–1.4; 2.1–2.7 |
| `screen-04-child-profile.svg` | Create, select, edit and delete child profiles | UC-05 | 5.1–5.8 |
| `screen-05-search-preferences.svg` | Save subject, budget, availability, regions and optional journey constraints | UC-06 | 6.1–6.10 |
| `screen-06-match-results.svg` | Show matches and non-matches with travel details and one reason per non-match | UC-07, UC-07a, UC-07b | 7.1–7.15 |
| `screen-07-shortlist.svg` | Review/remove saved centres and choose 2–4 for comparison | UC-08 | 8.1–8.9 |
| `screen-08-compare.svg` | Compare three shortlisted centres and identify best values | UC-09 | 9.1–9.6 |

## Interaction decisions

- The global top navigation preserves orientation across every desktop view. Parent-only screens retain the selected child and active preferences in a context strip.
- Map search accepts a place or six-digit postal code, while location use, no-results copy and provider Retry are visible as explicit states.
- Authentication has one provider hand-off action and no password field. Public capabilities and authenticated capabilities are clearly explained.
- Search constraints reveal travel buffer and maximum journey time only after an exact origin exists. Validation appears beside the affected budget input.
- Matching results separate matches from non-matches. Each non-match displays exactly one plain-language failure reason.
- Shortlist selection uses checkboxes and exposes the 10-centre capacity. Comparison uses stable attribute rows and three centre columns.

## HCI principles

- **Visibility of system status:** active navigation, selected child, active preferences, result counts, shortlist capacity and provider states remain visible.
- **Consistency and standards:** controls, card geometry, typography, labels and table alignment share a common desktop grid.
- **Recognition over recall:** preferences are repeated where decisions are made; comparison attributes remain fixed down the left column.
- **Error prevention and recovery:** bounded values are stated, validation is inline, deletion requires confirmation, and external failures provide Retry.
- **Accessible status:** MATCH / NO MATCH always combines text with ✓ / ✕ rather than relying on colour.
- **User control:** changing child, editing preferences, removing saved centres and changing comparison selection are available near their consequences.

## How to regenerate

Edit the standalone SVG XML directly while preserving the `viewBox="0 0 1440 900"`, shared greyscale tokens, single `#2563EB` accent, 32px outer gutter and 24px card rhythm. Update `index.html` and this table if filenames or requirement coverage change. Validate after edits with:

```sh
python3 - <<'PY'
from pathlib import Path
import xml.etree.ElementTree as ET
for path in sorted(Path('.').glob('screen-*.svg')):
    ET.parse(path)
    print('OK', path)
PY
```

Open `index.html` in a browser to review every mockup at its natural 16:10 aspect ratio.


This folder is the revised desktop mockup set carried forward from `lab1/completed-documents/ui-mockup-new`; the expanded centre and System Administrator states are specified in `../05-ui-extension-specification.md` and represented by `../dialog-map.*`.
