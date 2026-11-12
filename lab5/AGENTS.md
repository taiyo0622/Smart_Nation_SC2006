# Lab 5 submission instructions

## Source of truth

Use the implementation in [Lab 3](../lab3/) as the source of truth for every Lab 5 review and rewrite. Verify user journeys, permissions and UI states against the frontend, verify business rules and outcomes against the backend, and verify stored entities and relationships against the Prisma schema and SQL migrations. Use Lab 3 tests to corroborate behaviour and edge cases. Cite the relevant code paths when reporting discrepancies.

Exclude the existing Lab 5 SRS and its exports from review evidence. Rewrite the SRS from Lab 3. Treat the Lab 2 use case descriptions and existing diagrams as material to review against the implementation. Where the code leaves behaviour uncertain or shows an incomplete workflow, flag it for the user.

## Submission checklist

- [x] Copy the Lab 2 use case descriptions Word file into Lab 5 and preserve the Lab 2 original.
- [x] Review the copied use case descriptions against Lab 3. Report discrepancies and proposed changes by use case ID before editing the flows, actors or relationships.
- [x] Apply the agreed use case changes and align the cover version and revision history with the rewritten SRS.
- [x] Rewrite the SRS from Lab 3 and include the updated Use Case Model. Check that its actors, relationships and use case IDs agree with the descriptions.
- [x] Prepare class diagrams for the key classes and their relationships. Show enough detail to explain the important classes and simplify minor implementation details.
- [x] Prepare the UI state machine or dialog map from the implemented routes, states and transitions.
- [ ] Show each diagram to the user for review. Place its editable source and rendered export in `lab5/diagrams-final/` once the user approves it.
- [ ] Verify that the submission consists of the SRS with its updated Use Case Model, the use case descriptions, and the approved diagrams. The diagrams cover the Use Case Model, key classes and relationships, and the UI state machine or dialog map.
