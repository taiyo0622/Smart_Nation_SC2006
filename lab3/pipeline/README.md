# Pipeline verification

Application suites stay in `test/`, `frontend/test/`, and `e2e/`. This directory
contains pipeline orchestration, migration guards and production smoke tests.
The workflow is `.github/workflows/ci.yml` at the repository root.
See [DEPLOYMENT.md](DEPLOYMENT.md) for single-environment hosting setup.

## Commands from lab3

```sh
npm ci
npx playwright install --with-deps chromium
npm run test:pipeline
```

| Command                        | Verification                                                                                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run test:pipeline`        | Checks/build and browser suites; native database job is separate                                                                                       |
| `npm run test:pipeline:checks` | Migration guard/fixture tests, Prisma validation, backend/frontend/E2E type checks, backend/frontend tests, builds and compiled-production smoke tests |
| `npm run test:pipeline:e2e`    | Eight Chromium application flows with isolated PGlite SQL and synthetic identity/maps/places/routing                                                   |
| `npm run test:pipeline:db`     | Fresh native PostgreSQL install/acceptance and baseline-to-proposed migration upgrade/acceptance                                                       |

The runner stops on failure and strips inherited application credentials,
dotenvx keys, NODE_OPTIONS and VITE_* configuration from child processes. It never
decrypts env files. Prisma may report reading the committed encrypted `.env`;
the runner supplies its own DATABASE_URL.

## Migration job in GitHub Actions

No local Docker or hosted staging database is required. Actions creates a
PostgreSQL 16 service and removes it after the job. No Supabase secrets are used.
The job checks out full Git history and chooses a baseline:

- PR: the target branch tip, against the proposed merged code.
- Push to main: the previous main tip, against the pushed commit.
- Manual dispatch: the selected commit's parent.

The job then:

1. Rejects edits, deletions, renames and backdated additions to baseline migration
   history, and changes to the provider lock file. New migrations must append.
2. Builds a fresh `pipeline_test` database using all proposed migrations and runs
   the existing native backend acceptance suite.
3. Creates a separate empty `pipeline_test_upgrade` database, reconstructs the
   baseline migration history, and applies it with Prisma.
4. Seeds a synthetic account, Parent and child before the upgrade.
5. Applies proposed migrations and verifies the seeded fields/relationships
   survive unchanged.
6. Checks migration status and compares the upgraded database with the proposed
   Prisma schema using `migrate diff --exit-code`. A difference fails the job,
   including supported schema changes made without a matching migration.
7. Runs the native acceptance suite against the upgraded database.

A SQL error, schema difference, changed history, lost fixture or failed assertion
fails PostgreSQL acceptance and the aggregate CI gate. Require all three suite
jobs and CI gate for merging into main.

The supplied DB must be empty, loopback-only and named `pipeline_test` or
`pipeline_test_*`, with no URI query/fragment. Its user needs CREATE DATABASE
permission. The runner never resets/reuses a populated DB or drops databases;
the Actions service lifetime handles disposal. A baseline without migration
history fails explicitly instead of silently skipping checks. Initial branch
creation with an all-zero previous SHA requires a reviewed baseline.

For a separately provisioned disposable local DB, advanced callers can set
PIPELINE_DATABASE_URL and MIGRATION_BASE_REF when running test:pipeline:db.
Normal use is through Actions; no local database or Docker setup is needed.

## Limits

The baseline comes from Git, not live Supabase. It assumes production has that
committed history and no manual drift. CI never reads/writes production. Fixtures
cover a small legacy aggregate, not every real record. Each data transformation
should add feature-specific preservation and edge-case assertions.

Prisma's diff covers Prisma-supported structures. SQL-only CHECKs, triggers, RLS
policies and expression/partial indexes need dedicated SQL/application tests.
The guard/fixture unit tests use PGlite in memory; native migration/deploy/diff
execution runs in Actions PostgreSQL.

Production smoke tests launch the compiled server without a DB and verify health,
SPA assets/deep links, redirects, missing-asset 404s, guest guards and absence of
E2E reset routes. Browser tests substitute external providers. These do not prove
hosted DB/auth/provider configuration works; verify the deployed app after release.
See [E2E_TESTING.md](../docs/E2E_TESTING.md) for browser scope/failure artifacts.
