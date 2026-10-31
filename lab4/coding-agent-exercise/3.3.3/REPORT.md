# 3.3.3 Further experiment: code-quality review and context-provider refactoring

Date: 31 October 2026 (Singapore).

## Prompt and materials

We framed the code-quality review with this prompt:

> what is your opinion on the quality of the codebase and suggestions for refactoring.

We also directed attention to the frontend context-provider setup and asked the assistant to implement an agreed improvement. This was a focused review using the existing repository, rather than a blind review of an unknown codebase. The prompt above is the concise framing of the experiment; this report summarises the actual conversation instead of presenting a reconstructed verbatim transcript.

The assistant had the application source code. No separate design-diagram package or external data was supplied for this experiment. Relevant copies are in `inputs/`; the original entry point and routes are in `before/`.

## Assistant's opinion and suggested refactoring

The assistant identified a maintainability issue: application startup, authentication initialisation and a deeply nested tree of nine context providers were all assembled in `main.tsx`. Providers should not all be nested there indiscriminately. Their placement should follow which consumers need them and how long their state must survive.

The proposed approach was:

- Keep startup/configuration, the React root, StrictMode and BrowserRouter in `main.tsx`.
- Compose genuinely shared state in an `AppProviders` component.
- Wrap feature-specific route groups in layouts containing only the providers those features need.
- Use page-level providers when state belongs to one page.

The reason is responsibility and state lifetime: unrelated public screens should not mount private workspace state, but putting separate provider instances around related pages would reset filters or drafts when navigating between them. Shared route layouts offer a suitable middle scope.

## Group response and iteration

We agreed to the refactoring, with a refinement during the discussion. The assistant initially extracted the entire provider tree into AppProviders. We questioned whether providers should instead wrap only the pages that need them. The assistant acknowledged that extracting the tree improved organisation but did not improve provider scope. We then agreed to keep cross-page state shared and move feature-only providers to route layouts.

The assistant checked actual consumers before implementing the final structure. This mattered because some apparently feature-specific state is used more widely: the application shell reads child selection, the shared cart uses lesson-shortlist state, and centre details can start conversations that continue in Messages.

This experiment therefore involved a short design iteration and a user-requested scope correction. It was not a fully autonomous one-shot refactoring. No further user clarification or test-failure repair was required during the initial component-level verification after the refined design was agreed.

## Final implementation

| Provider/state | Final scope | Reason |
| --- | --- | --- |
| Authentication and authentication navigation | Shared AppProviders, inside BrowserRouter | Session and return/logout workflows span the application |
| Discovery | Shared AppProviders | Retains filters/map state when navigating away and back |
| Child selection and preferences | Shared AppProviders | Shell/setup continuation and several parent screens consume them |
| Lesson shortlist/cart | Shared AppProviders | Cart and saved selections span discovery/details/results/shortlist flows |
| Conversations | Shared AppProviders | Centre details initiate chats; messages and drafts must survive wider navigation |
| Administrator accounts | AdminAccountsLayout | Shared only by account list/detail routes |
| Centre management and registration review | WorkspaceLayout | Needed within `/workspace/*` for active centre/admin accounts |
| Centre details, invitation and centre offerings | Existing local providers | Already belong to the relevant pages/workflows |

The assistant added `AdminAccountsLayout.tsx` and `WorkspaceLayout.tsx`, each wrapping an Outlet in its provider after RoleGate grants access. `App.tsx` now groups the relevant routes beneath those layouts. `AppProviders.tsx` contains the seven shared providers and no longer mounts the account-administration or workspace providers globally.

Account filters and drafts survive navigation between account list and account detail. Workspace state survives navigation within its route area. Leaving either area unmounts its provider; returning creates a fresh feature session. This is an intentional lifecycle change: workspace drafts and administrator filters are not retained after leaving their feature group. Other cross-route state retains its existing lifetime.

Provider-internal identity/role/status guards remain in place. RoleGate prevents unauthorised feature mounting, while backend authorisation remains the authority for protected requests. Runtime configuration, Supabase client creation, invitation handling, router basename and startup error handling were retained. The frontend guide now documents the scopes and reset behaviour.

## Tests and outcome

The assistant retained the frontend regression suite, updated the shared-provider integration check and added six feature-layout cases. The additional tests verify:

- Shared contexts remain available to guest screens and discovery state survives route navigation.
- Account state survives list/detail navigation and resets after feature exit.
- Workspace data loads on entry, does not reload solely for navigation within the group, and starts fresh after exit.
- Guests, parents and suspended administrators cannot mount protected consumers or trigger workspace reads.
- Active centre accounts can enter their workspace while account administration remains unavailable.

Final validation passed:

- **349 frontend tests across 21 files.**
- **Frontend TypeScript checking and production build**, through `npm run build:frontend`.
- Formatting checks for the changed/new frontend source and tests, and Git whitespace checks.

The earlier extraction-only version passed 343 tests. The final route-scoped version passed the expanded 349-test selection. These initial checks used synthetic inputs and did not exercise a real browser. The subsequent Playwright phase below adds full-stack browser checks. Neither phase validates live authentication providers, a hosted database, deployment or performance targets. Backend tests were not rerun for this frontend-only change. The runner emitted a Node experimental localStorage warning, without failing the tests.

## Subsequent Playwright full-stack validation

After the provider refactoring, we asked the assistant to add Playwright so that the complete application stack could be checked in a real browser, rather than relying solely on component tests. This was an additional verification phase requested after the original refactoring.

The assistant added a Chromium configuration, eight browser tests, synthetic identity fixtures and a standalone loopback E2E server. The runner builds the production frontend and serves it through the real Express application. It uses an isolated in-memory PGlite database with the existing migrations and synthetic accounts, centres and lessons. Browser requests to the application `/api` endpoints are not mocked: the actual boundaries, controls, repositories and SQL writes execute. Only external identity/map/routing/places services are substituted; the real login UI and Supabase client receive synthetic authentication responses.

The eight passing browser flows cover guest discovery/filter persistence; parent child creation, preferences, matching and lesson saving; parent draft retention/logout cleanup; centre-details-to-messages navigation, message drafts and sent-message persistence; administrator list/detail filters and reset on exit; centre workspace draft retention/reset; guest/parent UI and API denial; and a 390-pixel mobile smoke check. Tests also reject uncaught browser exceptions and application API server errors. Database reset and test-auth facilities exist only in the separate E2E harness and were not added to the production entry point.

Initial browser runs required corrections to the test setup: selectors were aligned with the actual labels/links, the save-lesson flow was corrected to go through centre details, and synthetic logins were given distinct tokens so that logout revocation was respected. The backend correctly rejected reuse of the old test token. These corrections changed the test harness rather than weakening application behaviour or changing the provider implementation.

Final results on 31 October 2026:

- **8/8 Chromium browser tests passed**; the final run took 22.1 seconds.
- **349/349 frontend component/integration tests passed** across 21 files.
- E2E TypeScript checking passed; frontend TypeScript checking and production build passed as part of the browser runner.
- No provider-wrapping defect was found in the exercised browser flows.

This increases confidence that the named user journeys work with the new context scopes. It does not prove every application feature, real provider integration, native multi-connection PostgreSQL behaviour or production deployment is correct. No live provider accounts or existing application data were changed. The setup and run commands are documented in `after/docs/E2E_TESTING.md`; the executable originals are in the repository's `lab3/e2e` directory.

## Evaluation against expectations

The final outcome met the agreed structural goal: main.tsx handles startup, shared state has an explicit composition component, and feature-only state is scoped to the routes that use it. The assistant could complete the implementation and validation, but human review improved the design: merely moving every provider into a different file was an incomplete answer to provider ownership and scope.

This demonstrates a useful way to work with an AI coding assistant: ask for reasoning, inspect whether a proposal solves the underlying issue, then agree on lifecycle requirements before editing. Tests should cover both intended persistence and intended resets. Passing these checks supports the refactoring, but does not prove full behavioural equivalence or a performance improvement.

The assistant did not fail to implement the refined task. For a future review, explicitly asking it to map provider consumers and state lifetimes before proposing changes would increase the chance of reaching the final design immediately.

## Assistant identity and evidence

The report records the prompting, materials, design iteration, implementation and outcome in prose, as permitted by the exercise brief.

- `before/`: original main.tsx and App.tsx.
- `inputs/docs/` and `inputs/frontend/`: relevant reference materials, without a redundant lab3 folder.
- `after/docs/` and `after/frontend/`: final guide, code and tests.
- `evidence/frontend-tests.txt` and `evidence/frontend-build.txt`: final validation output.
- `evidence/refactoring.patch`: final source/test/document changes.
- `evidence/playwright-tests.txt` and `evidence/e2e-typecheck.txt`: subsequent full-stack browser and E2E type-check results.
- `after/e2e/`, `after/playwright.config.ts` and `after/tsconfig.e2e.json`: browser harness and test configuration.

Copies are evidence snapshots, not an independently runnable application. Run the application and checks from the repository's `lab3` directory.
