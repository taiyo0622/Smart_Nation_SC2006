# Playwright application tests

These tests run the production frontend in Chromium against the real Express application and an isolated in-memory PGlite PostgreSQL-compatible database. They exercise the actual AppProviders/route layouts, HTTP boundaries, controls, repositories and SQL persistence together. Application `/api` responses are not mocked by the browser.

## Run

From `lab3`:

```sh
npm ci
npx playwright install chromium
npm run test:e2e
```

The Makefile provides equivalent commands: `make test-e2e`, `make test-e2e-headed` and `make test-e2e-report`.

Playwright builds the frontend, starts its own test server at `http://127.0.0.1:4179`, runs the tests and stops that server. A normal development server is not required. The configured test server must own its port; it never reuses an unrelated server. Override `E2E_PORT` if needed.

```sh
npm run test:e2e:headed       # Watch the browser interact with the app
npm run test:e2e -- --debug  # Step through a test in Playwright Inspector
npm run test:e2e:report      # Open the HTML report after a run
npm run typecheck:e2e        # Type-check the harness and tests
```

Use `npm run test:e2e -- --grep "admin:"` (or `parent:`, `centre:`, `conversations:`) to select a flow. The test runner uses one worker because each test resets the same isolated database. Keep this setting unless database isolation is changed too.

## What the suite covers

| Flow                     | What is verified                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Guest discovery          | Real search results/filter API; filters survive navigating to account access and back                        |
| Parent learning flow     | Child creation, preferences, matching, lesson selection across routes, saved lesson persistence after reload |
| Parent drafts and logout | Unsaved child form resets when reopened after navigation; logout also clears private draft state             |
| Centre enquiry           | Details-to-messages navigation, draft persistence across routes, sent message persistence after reload       |
| Administrator accounts   | Account list/detail share filters; exiting resets them; registration-review workspace mounts                 |
| Centre workspace         | Registration draft survives workspace tabs; leaving the feature clears it; owned centres load                |
| Access denial            | Guest/parent UI guards and real API authentication/role rejection                                            |
| Mobile smoke             | Discovery/account access at 390px and account-access page overflow                                           |

Each test also checks for uncaught browser errors and application API responses with status 500 or greater. Expected 401/403 denial responses are asserted separately. Assertions use user-visible controls and Playwright's waiting assertions instead of fixed sleeps.

## Isolation and external services

`e2e/server.ts` is a separate test entry point. It never loads `.env`, and injects its own database and identity/maps/places/routing adapters. Existing migrations are executed against a new in-memory database only; they are not edited, reapplied to development or run against production. The seed supplies synthetic Parent, Centre and Administrator accounts and approved centres/lessons. `POST /__e2e/reset` exists only on this test harness, bound to loopback, and recreates seed data before each test. It is never mounted by the production entry point.

The real Supabase client and login UI are used, with synthetic password-session responses for the reserved `identity.e2e.invalid` service. Map tile images are replaced with a blank local test image. The backend uses deterministic external-service adapters. These substitutions make provider-scope and application integration checks repeatable without credentials, provider accounts or external traffic.

This is full-stack browser testing with substituted external services. It does **not** validate hosted Supabase authentication, real email/invitations, live OneMap/Google responses, native PostgreSQL multi-connection locking, production deployment, load performance or every application feature. A successful run supports the named flows; it cannot establish that every path through the entire application works.

## Failure evidence

The HTML report is in `playwright-report/`. On failure, `test-results/` contains screenshots, traces and video. Open a trace with:

```sh
npx playwright show-trace test-results/<failed-test>/trace.zip
```

These generated folders and local authentication-state folders are Git-ignored. The fixture credentials are synthetic and intentionally committed; never replace them with real credentials or copy production sessions into traces.

The setup uses Playwright's documented [webServer lifecycle](https://playwright.dev/docs/test-webserver) and [test configuration](https://playwright.dev/docs/test-configuration).

## Recorded verification

On 31 October 2026, all **8 Chromium browser tests passed** against the production frontend and isolated application server. The 349 frontend component/integration tests also passed, along with the E2E TypeScript check and the frontend TypeScript check/build performed by the browser runner. The final browser run took 22.1 seconds on this machine; this is test-run duration, not a performance benchmark.
