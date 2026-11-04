# Directory guide

The hourly-offerings refinement adds `src/domain/pricing.ts` (pure rate selection), `src/controls/CentreLocationControl.ts` (authoritative OneMap address/region normalisation), and `CentreOfferingsEditor.tsx` (provider-owned subject/level/format configuration). `frontend/dev-preview/` is UI-only synthetic verification, not a production or authenticated API route. See [hourly offerings](HOURLY_OFFERINGS.md).

All paths below are relative to `lab3/`. This guide describes the current implementation, including the distinction between course terminology and supporting infrastructure.

## Backend directories

| Directory           | Responsibility                                                                                                                                                           | Example                                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/boundaries/`   | Server-side interaction layer: HTTP routes, request validation, authentication entry guards and response formatting. Delegates use-case decisions to controls.           | `ChildProfileBoundary.ts` accepts child-profile requests; `HttpBoundary.ts` shares bearer/role handling. `middleware.ts` provides cross-cutting HTTP behaviour.                 |
| `src/controls/`     | Business application logic: coordinates use cases, applies role/ownership and domain rules, and manages atomic changes through collaborators.                            | `ChildProfileControl.ts` prevents removing a subject still used by saved preferences.                                                                                           |
| `src/domain/`       | Domain vocabulary, entity record types, validation schemas, application errors and pure computations. These modules do not open database connections or make HTTP calls. | `types.ts` defines `Account` and `ChildProfile`; `validation.ts` validates inputs; `regionBoundaries.ts` dissolves supplied geometry.                                           |
| `src/repositories/` | Persistence adapters for reading and writing our application's PostgreSQL data. Encapsulates parameterised SQL and record projections, not HTTP responses.               | `ParentRepository.ts` reads/saves children and preferences; `Database.ts` defines the database port and transaction unit of work.                                               |
| `src/db/`           | Low-level PostgreSQL connection lifecycle. Keeps connection pooling separate from entity queries.                                                                        | `pool.ts` creates and closes the shared `pg` pool.                                                                                                                              |
| `src/gateways/`     | Adapters to external systems, hiding provider-specific requests, authentication, timeouts and response formats behind application-facing operations.                     | `OneMapGateway.ts`, `OneMapRoutingGateway.ts`, `SupabaseIdentityGateway.ts`; `ports.ts` declares active provider contracts. `OneMapTokenProvider.ts` manages server-only token renewal. |
| `src/config/`       | Reads runtime settings and defines the intentionally public configuration allowed to reach the frontend.                                                                 | `env.ts` reads database/process settings; `publicConfig.ts` exposes only safe Supabase Auth settings.                                                                           |
| `src/routes/`       | Small operational routes outside the main use-case boundary classes.                                                                                                     | `health.ts` implements process and database health checks. New stakeholder operations belong in `boundaries/`, not here.                                                        |
| `src/scripts/`      | Local maintenance commands, not user-facing API operations.                                                                                                              | `stopServer.ts` locates and stops this project's development processes.                                                                                                         |

### Backend entry files

- `src/server.ts`: starts the HTTP listener and handles server shutdown.
- `src/app.ts`: configures Express, middleware, health checks, frontend serving and error handling.
- `src/Application.ts`: composition root—constructs controls, repositories and gateways, injects collaborators, and mounts boundary routers. It wires the application together rather than implementing individual business rules.

## Repositories versus gateways

A **repository** accesses data owned by this application: accounts, child profiles, preferences and tuition-centre records in PostgreSQL. A **gateway** communicates with an external provider: OneMap geography/routing or Supabase Auth identities. Google Places integration has been retired; ordinary Google Maps links are external URLs, not gateway calls.

Supabase hosts both services, but their responsibilities differ: PostgreSQL queries go through repositories; Supabase Auth API calls go through an identity gateway. Repositories and gateways are supporting implementation patterns, not additional boundary/control/entity categories required by the course.

## Mapping to boundary, control and entity

- **Boundary:** React pages are visual interaction points; backend `*Boundary` classes are HTTP interaction points. Here, “interface” means an interaction surface, not necessarily a TypeScript `interface` declaration.
- **Control:** `*Control` classes implement and coordinate business use cases.
- **Entity:** domain objects such as `Account`, `ChildProfile` and `Preferences`. Their current code representation is typed records in `src/domain/types.ts`; persistent structure is defined in `prisma/schema.prisma`. There is currently no separate `src/entities/` directory or concrete entity-class layer.

The course slide separates business objects from persistent storage. A database table stores an entity's state; a repository is the mechanism for accessing it, not the entity itself. Some current controls execute SQL through the database port within transactions, so this implementation should not be described as a strict four-layer entity-class architecture. See [architecture and traceability](ARCHITECTURE.md) for that distinction.

For a typical child-profile request:

`ChildrenPage → ApiClient → ChildProfileBoundary → ChildProfileControl → ParentRepository → PostgresDatabase → PostgreSQL`

The returned `ChildProfile` record represents the entity data. Controls may also invoke gateways or other controls when a use case needs external information or shared rules; not every operation follows one identical chain.

## Frontend directories and entry files

| Path                          | Responsibility                                                                                                                | Example                                                                                                                                             |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `frontend/src/pages/`         | Route-level screens; composes UI and consumes shared state through context.                                                   | `BrowsePage.tsx`, `ChildrenPage.tsx`, `AuthPage.tsx`.                                                                                               |
| `frontend/src/contexts/`      | Providers and hooks for shared state, loading/errors and workflows. Avoids passing application state through chains of props. | `AuthContext.tsx` owns authentication state; `DiscoveryContext.tsx` owns search filters and boundary geometry.                                      |
| `frontend/src/components/`    | Reusable UI and map components. Use clearly typed props only where needed; components can consume context directly.           | `CentreMap.tsx`, `DiscoveryFilters.tsx`, `RoleGate.tsx`, `ui.tsx`. Frontend role gates assist navigation; backend permissions remain authoritative. |
| `frontend/src/api.ts`         | Shared API client: backend requests, bearer attachment, safe errors and bounded session-refresh retry.                        | Used by providers rather than duplicating request logic in each screen.                                                                             |
| `frontend/src/authStorage.ts` | Tab-scoped authentication storage helpers.                                                                                    | Keeps Supabase session persistence separate from UI components.                                                                                     |
| `frontend/src/types.ts`       | Frontend data contracts for API responses and screen state.                                                                   | These types are not database access or persistent entities themselves.                                                                              |
| `frontend/src/App.tsx`        | Provider composition, navigation shell and routing.                                                                           | Places shared providers above screens.                                                                                                              |
| `frontend/src/main.tsx`       | Browser entry point.                                                                                                          | Mounts the React application.                                                                                                                       |
| `frontend/src/styles*.css`    | Shared styling and focused screen styles.                                                                                     | `styles.explorer.css` styles the map-first discovery layout.                                                                                        |

Lesson shortlist and comparison state lives in `frontend/src/contexts/LessonShortlistContext.tsx`. `ShortlistPage.tsx` shows saved lesson entries and legacy references with subject/year/day filters; `LessonSaveButton.tsx` queues specific Sessions from centre details, `LessonCart.tsx` renders the bottom selection bar, native modal confirmation, child tag editor and filter, `LessonComparisonPage.tsx` renders selected compatible lessons, and `FoundUsingTags.tsx` retains private historical annotations. `LessonShortlistControl.ts` implements the new owner-scoped APIs; `ShortlistControl.ts` retains centre-based compatibility APIs. See [Shortlist](SHORTLIST.md) and [Lesson comparison](LESSON_COMPARISON.md).

Preference/matching state lives in `frontend/src/contexts/PreferenceContext.tsx`, independently of DiscoveryContext. PreferencesPage/ResultsPage consume it directly. MatchingControl reads the nationwide published catalogue through CentreRepository; DiscoveryControl supplies region resolution/public projection and optional snapshots. Optional device location fills an origin draft only on the user's explicit action. See [the accepted contract and test evidence](PREFERENCE_RANKING.md).

## Schema, tests, documentation and tooling

| Path                       | Purpose                                                                                                                                                                                   |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prisma/`                  | PostgreSQL schema and migration history. Prisma manages schema changes; runtime queries currently use `pg`, not Prisma Client.                                                            |
| `prisma/migrations/`       | Versioned SQL changes. Keep applied migrations as history; new database changes need a new migration.                                                                                     |
| `test/`                    | Backend rule, gateway, HTTP and database acceptance tests. `fixtures.ts` supplies test-only records/adapters; it is not production seed data. Live PostgreSQL acceptance runs separately. |
| `frontend/test/`           | Frontend provider, API-refresh and component behaviour tests.                                                                                                                             |
| `docs/`                    | Architecture, API usage, permissions, frontend behaviour, OneMap authentication and boundary-source documentation.                                                                        |
| `.husky/`                  | Git-hook setup, including environment encryption before committing.                                                                                                                       |
| `Makefile`                 | Convenient development, stopping, build, testing and environment-management commands.                                                                                                     |
| `package.json`             | npm scripts, dependencies and frontend workspace registration.                                                                                                                            |
| `.env` / `.env.production` | Encrypted development/production settings. `.env.keys` contains private decryption keys and must stay out of Git. Example files document settings without real credentials.               |
| `dist/`                    | Generated backend JavaScript from TypeScript compilation for production. Edit `src/`, not this output.                                                                                    |
| `frontend/dist/`           | Generated browser assets served by Express in production. Edit `frontend/src/`, not this output.                                                                                          |
| `node_modules/`            | Installed dependencies; generated by npm, not application source.                                                                                                                         |

For implementation changes, start with the folder owning the responsibility: request handling in boundaries, business decisions in controls, local data queries in repositories, and provider behaviour in gateways.

### Centre workspace additions

- `src/domain/academics.ts`: shared academic-year type. Years do not imply an exam pathway.
- `frontend/src/pages/CentreWorkspacePage.tsx`: top-level tabs and the centre-details/offered-lessons route flow; reads shared providers.
- `frontend/src/pages/RegistrationStatusPage.tsx`: status table, read-only filtering, submitted snapshots/history and links back to draft editing.
- `frontend/src/components/CentreOfferingsEditor.tsx`: year → subject overview and context-backed lesson configuration. Internal `offering` identifiers remain for API compatibility; the UI says “offered lessons”.


## Centre details and timetable

`frontend/src/contexts/CentreDetailsContext.tsx` owns independent local/provider loading and targeted recovery; `centreDetailsPresentation.ts` formats safe contact/hours/attribution. `CentreLessonContext.tsx` owns timetable filters and five-lesson pages; `components/CentreLessonTable.tsx` renders equal-height complete rows and pager controls. `pages/DetailsPage.tsx` composes these providers with the existing shared shortlist/cart. Backend routes remain in `DiscoveryBoundary.ts` and `DiscoveryControl.ts`; no new persistent entity is added. See [Centre details](CENTRE_DETAILS.md).

## Authentication navigation

`frontend/src/authDestination.ts` validates known destinations, roles and expiring intent. `contexts/AuthNavigationContext.tsx` owns same-tab continuation and logout routing/recovery above keyed private providers. `components/AuthContinuation.tsx` supplies LoginLink and explicit required-setup guidance. AuthPage/RoleGate consume that state; AuthContext retains authentication cleanup responsibility. `test/auth-navigation.test.tsx` verifies the workflow; `dev-preview/auth-navigation.html` is synthetic UI evidence only. See [Authentication navigation](AUTH_NAVIGATION.md).

## T11 form and time-display additions

`frontend/src/contexts/ChildContext.tsx` now owns editing drafts/errors/cancel/save/delete and private-scope invalidation. `pages/ChildrenPage.tsx` supplies accessible adjacent field/group messages. `timeDisplay.ts` formats recurring wall-clock values and Singapore timestamps; `components/TimeInput.tsx` preserves native values and associated AM/PM previews. `styles.child-editor.css` scopes existing Hallmark styling; `dev-preview/child-validation.html` is synthetic only. `src/domain/validation.ts` separates legacy profile parsing from hourlyPublicationData for new centre writes; boundaries/controls remain authoritative. See FRONTEND.md and HOURLY_OFFERINGS.md.
