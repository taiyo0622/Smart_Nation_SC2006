# Lab 3 documentation

Keep one current document per feature/topic. Edit it in place when decisions change; remove superseded instructions instead of adding revision/correction files or overriding prefaces. Preserve stable requirement/use-case IDs, compatibility rules, open gaps and honest verification limits. Follow [WORKFLOW.md](../../WORKFLOW.md) for agreed cycles.

## Feature guides

Public map/list search: [Discovery](DISCOVERY.md), including radius and full-region scope. Preferences and nationwide matching were accepted on 16 October 2026; their optional origin controls do not complete the separate travel feature (T05/R01). Shortlist, including historical Found using tags, was accepted on the same date; T04 centre comparison is next for review. See [current preference contract](PREFERENCE_RANKING.md) and [next-cycle priorities](TASK_PRIORITIES.md).

| Topic                                                                 | Current document                                |
| --------------------------------------------------------------------- | ----------------------------------------------- |
| Registration, rejected corrections and administrator review           | [Centre registration](CENTRE_REGISTRATION.md)   |
| My centres, lesson editing/import and publication                     | [Centre management](CENTRE_MANAGEMENT.md)       |
| Academic years, hourly prices, budgets and migrations                 | [Hourly offerings](HOURLY_OFFERINGS.md)         |
| Preferences, matching presentation, cached ranking and stale recovery | [Preference and ranking](PREFERENCE_RANKING.md) |
| Shared Parent saved list, Found using tags and subject/day filters    | [Shortlist](SHORTLIST.md)                       |
| Roles, ownership and access checks                                    | [Authorization](AUTHORIZATION.md)               |
| OneMap credentials and automatic token renewal                        | [OneMap authentication](ONEMAP_AUTH.md)         |
| Official regions, geometry, highlights and caching                    | [Region boundaries](REGION_BOUNDARIES.md)       |

## Technical and planning references

- [Project setup](../README.md)
- [Architecture](ARCHITECTURE.md), [Directory guide](DIRECTORY_GUIDE.md) and [API](API.md)
- [Frontend, auth configuration and shared UI policy](FRONTEND.md)
- [Feature coverage/open gaps](FEATURE_AUDIT.md) and [Task priorities/release gates](TASK_PRIORITIES.md)
- [Coursework document and diagram index](../completed-documents-ver-2/README.md)

## Document authority

Lab 1 mockups are design references; Lab 2 originals and historical AI exchanges remain untouched. Copied Lab 3 coursework documents retain their academic purpose and stable IDs. Current feature guides govern agreed behaviour where older exports differ. Removing an obsolete note never removes unmet requirements or authorises implementation.

Word/PDF exports now include nationwide Parent matching, map-independent result context, explicit optional device-origin/Clear origin semantics and the shared twenty-entry Shortlist with independent filters and private historical tags. See the [completed Parent alignment](../completed-documents-ver-2/README.md#parent-journey-word-document-review). Six Word files, matching PDFs and affected diagram masters/figures were updated and visually checked on 16 October 2026. Centre navigation still needs My centres, separate lesson/import pages, log-only status and rejected-application selector reconciliation. Full runtime design-class/dialog/architecture reconciliation remains D01; this scoped alignment does not claim submission, live-provider or deployment acceptance.

The stack is OOP TypeScript Node/Express, Supabase PostgreSQL/Auth, Prisma migrations and React contexts, without Docker. Express serves compiled frontend assets in production. Boundaries mediate interaction, controls coordinate business logic, entity records represent persistent data, repositories persist records and gateways isolate providers. This is not a runtime class-with-methods claim for every conceptual entity. Google address verification, automatic approval and review-text import remain deferred.
