# Lab 3 System Architecture — TuitionFinder SG

This folder holds the Lab 3 **System architecture** deliverable (Lab 3 manual §3.1.2 and §4).
[`System_Architecture.excalidraw`](System_Architecture.excalidraw) is the editable master, and [`System_Architecture.png`](System_Architecture.png) / [`System_Architecture.pdf`](System_Architecture.pdf) are its exports.

![System architecture](System_Architecture.png)

## What the diagram shows

Lec 12 defines a software architecture as **{components, connectors}**: it is higher-level than a class diagram and hides class detail. So this diagram shows:

- **Deployment nodes** (dashed containers): web browser, Node.js server, Supabase project, Google Maps Platform, OneMap.
- **Components** inside each node:
  - In the server, these are arranged as **subsystems × layers**. The five vertical subsystems match design class sheets CD1–CD5.
  - The three horizontal layers are Presentation «boundary», Application logic «control», and Data access & integration «DAO»/«gateway».
- **Connectors**, labelled by mechanism:
  - Solid arrows are network connectors, labelled with their protocol.
  - Dashed arrows are in-process «call» dependencies.
  - Red arrows are deviations from strict layering, numbered ①–⑤. They follow the same rule: solid red is a network connector (① ②), dashed red is an in-process call that skips a layer (③ ④ ⑤).

Class-level detail (attributes, operations, multiplicities) is in [CD0–CD6](../2-design-model/README.md), not here.

## How the architecture was derived (Lec 12 §4: FR → NFR → principles → patterns → constraints)

| Step | Input | Decision |
|---|---|---|
| Functional requirements | Use cases UC-01 – UC-16, dialog map | Group the use cases into five cohesive subsystems: Accounts & Access, Parent Discovery & Matching, Shortlist & Comparison, Centre Onboarding & Review, Conversation. |
| Non-functional requirements | SRS §5 | **Security:** 12.1 HTTPS everywhere; 12.2 passwords stay with the Identity Provider; 12.3/12.6 server-side role and ownership checks; 12.4 secrets stay on the server. **Maintainability:** 13.8 each provider behind a replaceable interface. **Reliability:** 11.2 provider failure never changes stored data; 13.6 recoverable retry state. **Performance:** 10.3–10.5 response-time targets (markers in 3 s, results in 5 s without routing and 15 s with routing), supported by 10.6's 10 s timeout on each journey request. |
| Design principles | Lec 12 slide 17 | **Separation of concerns:** UI / logic / data. **Low coupling:** controls see only gateway interfaces. **High cohesion:** one subsystem per use-case group. **Open-Closed:** a new provider is a new adapter class. **Single responsibility:** one control per use-case group. |
| Architectural styles | Lec 12 §5–6 | **Client–server** between browser and Express, because the browser must never hold secrets (12.4) or make authorisation decisions (12.6). **Strict 3-layer** inside the server: boundary → control → DAO/gateway, with downward calls only. **Repository (data-centred)** for persistent data in one PostgreSQL database. |
| Constraints | SRS §2.5, Lab 2 technology report | TypeScript on both tiers; Express 5 on Node.js 24 LTS; React 19 + Vite; Supabase-hosted PostgreSQL and Auth; Prisma for migrations only; OneMap for Singapore geography and default planned/approximate routing; optional Google Places and a retained non-default Google routing adapter. |

## Layering rules and how they are enforced

1. **The browser talks only to `/api`, for application data.** Every request goes through the Express middleware. After that there are three kinds of route:
   - **Public:** centre discovery, the map routes and `/api/config` return public data only.
   - **Registration:** `/register` verifies the provider identity itself, through `AccountControl`.
   - **Protected:** everything else is wrapped in `HttpBoundary.protectedAction`, which authenticates the bearer token, checks account status and role through `AccountControl`, runs the use case and serialises the result. Whether a record belongs to the caller is checked later, in the controls and the repository SQL.

   Together these satisfy SRS 12.3, 12.6 and 12.8.
2. **Boundaries call controls; controls call repositories or gateways.** No boundary touches SQL, and the only boundaries that call a provider directly are deviations ③ and ⑤ below.
3. **Controls may call controls in the same layer**, for example ShortlistControl → MatchingControl → TravelControl. A same-layer call is allowed under Lec 12's layered constraint.
4. **External providers sit behind interfaces** (`IdentityGateway`, `PlacesGateway`, `RoutingGateway`, `MapsGateway`) and are adapted into domain types. This satisfies SRS 13.8.
5. **`Application`** (the Fox p. 341 start-up class) builds the long-lived objects (gateways, controls, boundaries) and injects them through constructors, so tests can replace PostgreSQL and the providers with fakes. Controls create repositories per transaction, on the unit of work they are given.

## Deviations from strict layering (drawn as built)

| # | Connector | Why it exists | Status |
|---|---|---|---|
| ① | Browser → Supabase Auth (supabase-js sign-in / refresh) | SRS 12.2 requires password handling to stay with the Identity Provider, so passwords never reach our server. Protected routes still verify the bearer token server-side (`protectedAction` → `AccountControl` → `IdentityGateway`). | Kept by design |
| ② | Browser → OneMap map tiles | The tiles are public static images with no application data. Proxying them would only add latency and server load. | Kept by design |
| ③ | `MapBoundary` → `MapsGateway` | This skips the logic layer. | Fix in Lab 4: add `MapControl` (design-model follow-up 3) |
| ④ | Controls → `Database` port (inline SQL) | Eight controls run SQL inside their unit of work instead of going through a repository: `AccountControl`, `ChildProfileControl`, `PreferenceControl`, `LessonShortlistControl`, `ShortlistControl`, `CentreRegistrationControl`, `CentreProfileControl` and `ConversationControl`. | Fix in Lab 4: new Shortlist, Registration and Conversation repositories, and move the rest into existing ones (follow-ups 1–2) |
| ⑤ | `AccountAccessBoundary` → `OidcIdentityGateway` (only when OIDC is configured) | The OIDC login endpoints call `beginLogin`, `completeLogin` and `cancelLogin` on the gateway directly, which skips the logic layer. | Fix in Lab 4: route them through `AccountControl` (follow-up 4) |

Showing these openly keeps the diagram consistent with the code and with the `{planned}` convention in CD0.

## Deployment assumptions

- The **server runs as a single Node.js process**. It runs locally during development, and in production on any long-running Node host, with HTTPS terminated by that host (see `lab3/README.md`).
- Running more than one process would need shared storage for rate limits, OIDC state and the result cache, as noted in [ARCHITECTURE.md](../../docs/ARCHITECTURE.md). That is outside the current scope.
- **The OIDC identity adapter** (`OidcIdentityGateway`) is an alternative strategy that `createIdentityGateway()` selects from configuration. The default deployment uses Supabase Auth.

## Regenerating the PNG

Edit the `.excalidraw` master in Excalidraw (or the VS Code extension) and export it. To render from the command line, starting at the repository root:

```bash
cd excalidraw-diagram-skill/references
uv run python render_excalidraw.py ../../lab3/deliverables/3-system-architecture/System_Architecture.excalidraw --width 3400 --scale 1
```

Revision 3.7 (20 October 2026) preserves the reviewed component/connector layout. The OneMap gateway component covers maps and routing with shared token renewal; Google Routes is explicitly retained, not the runtime default. Search Preferences declares departure readiness. LessonShortlistProvider retains private queue-time travel history, and comparison displays it without a separate travel page or routing. No database structure changes arise from this documentation revision.

Revision 3.8 (21 October 2026) aligns the affected masters and exports with optional Search Preferences, Public Transport (bus/train), internal travel allowance/limit, matching-only concise cards and readable OneMap origin labels. Saved comparison history remains descriptive; no automatic comparison routing or child filtering is introduced. Reviewed geometry and unrelated model content remain unchanged.


Revision 3.9 (23 October 2026) includes the implemented Messages inbox/thread and ConversationProvider in the browser tier. ConversationControl adds authenticated metadata checks and sequential forward paging; the provider schedules visible thread checks every five seconds and inbox checks every fifteen seconds, pausing hidden/away and backing off failures to sixty seconds. No push service, new deployment node or schema is added. The existing node/connector geometry is retained; planned DAO work and broader architecture acceptance remain separate.


## Account administration reconciliation

Revision 3.10, begun 23 October and verified 24 October 2026, reconciles public Auth-only signup before verified role/profile completion, the Accounts table and dedicated `/app/admin/accounts/:id` configuration page, intended-identity invitations, and permanent account/Auth/private-data deletion with anonymised shared history. Centre registrations are on the account page; the Accounts collection has no Registrations column. Returning preserves provider-owned list state. Suspend retains data; failed removal remains Pending deletion with explicit retry. Current centre ownership must transfer first. No roleless-account schema or signup persistence change is introduced.

Seven current Word/PDF pairs are refreshed. Nine diagram masters/PNG exports update account navigation, provider responsibilities, nullable identity links and deletion policy; all fifteen masters retain every existing element ID, position, size and connector. Six matching embedded figures are refreshed. The unchanged use-case graph needs no new actor or relationship. DOCX package/XML/relationship/template checks pass; genuine technology-report AI paragraphs and the separate historical report are preserved. The rendered set contains 129 pages. Lab1/2 and all migration files are unchanged. No database, provider or production action occurs in this reconciliation. Current UI evidence is 263 frontend tests plus type checks/build and a synthetic account list/detail/back-navigation check. Earlier 163 backend/32 rollback-only native tests remain separate dated evidence; live invitation delivery, actual Auth deletion, human-account, performance/release and broader D01 acceptance remain open.


## Discovery and API performance reconciliation — revision 3.11, 24 October 2026

Seven current Word/PDF pairs and four reviewed diagram masters/PNG exports now describe database-only centre keywords, full eligible counts, ≤200 map items, 20-centre pages, one optional coarse-to-local expansion and flat centre-detail links. Viewport refresh retains applied geography; Search this area alone applies the panned origin. Diagram geometry and historical AI/Lab1/2 originals are preserved. Transient map DTOs introduce no persistent entity or schema change.

SRS 10.3/10.10–10.12 set P2 acceptance targets: 10,000 published synthetic centres, 10 concurrent users, p95 successful API response ≤1 s, visible map ≤3 s and uncompressed JSON ≤512 KiB. Cached geometry eliminates per-centre provider calls; map reads omit Session collections. Candidate scanning remains, so **load performance is unverified**. No database/schema/migration/production change is included. The scoped T08 coursework/NFR wording gap is closed; broader D01, human/live-provider and load acceptance remain open. See the current Discovery guide and SRS for benchmark conditions and measurement requirements. Existing 177 backend/276 frontend checks are synthetic functional evidence, not a load benchmark.


## T09 details state pending review

CentreDetailsProvider independently loads public local details and optional linked provider data through DiscoveryBoundary → DiscoveryControl → PlacesGateway. Targeted retry retains the dated provider snapshot and local timetable/filter/cart state; server visibility and linkage checks remain authoritative. CentreLessonProvider owns five-lesson pages and dependent filters; shared cart state remains in LessonShortlistProvider. The browser component note and matching PNG reflect these responsibilities without a new node, connector or persistence change. Human/model review remains open; see [current traceability](../../docs/ARCHITECTURE.md#requirements-to-tests-traceability).
