# TuitionFinder SG - Lab 3

Non-Docker OOP TypeScript, Node.js, Express and Supabase PostgreSQL backend for the SC2006 Lab 3 implementation.

## Lab 3 deliverables

Every deliverable listed in the Lab 3 manual §4 is in [`deliverables/`](deliverables):

| #   | Deliverable (manual §4)                                                         | Where                                                                                                                                                      |
| --- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Complete Use Case model (diagram and descriptions)                              | [`deliverables/1-use-case-model/`](deliverables/1-use-case-model/README.md)                                                                                |
| 2   | Design Model: class diagram and dialog map                                      | [`deliverables/2-design-model/`](deliverables/2-design-model/README.md)                                                                                    |
| 3   | System architecture                                                             | [`deliverables/3-system-architecture/`](deliverables/3-system-architecture/README.md)                                                                      |
| 4   | Application skeleton                                                            | [`deliverables/4-application-skeleton/`](deliverables/4-application-skeleton/README.md) (the code itself is in `src/`, `frontend/`, `prisma/` and `test/`) |
| 5   | AI project-initialisation PDF report (§3.3.5) and the AI-generated skeleton zip | [`deliverables/5-ai-report/`](deliverables/5-ai-report/README.md)                                                                                          |

Each diagram folder has a PDF and PNG export beside its editable `.excalidraw` master. Updated copies of the Lab 2 documents (SRS, data dictionary, analysis class diagrams, initial dialog map, technology stack report) are in [`reference/lab2-carryover/`](reference/lab2-carryover/README.md), and the earlier technology report is in [`reference/earlier-tech-report/`](reference/earlier-tech-report/README.md). Feature and API documentation is in [`docs/`](docs/README.md).

## Current documents and edit workflow

Latest implemented onboarding: [register centre first, add lessons after approval](docs/CENTRE_REGISTRATION.md). Registration is details-only, approved owners manage lessons separately, and a new centre stays hidden until its first complete lesson is published. No new migration is required for this split.

All 29 Lab 2 documents and supporting files have Lab 3 copies, preserving both original folder structures. Start with [current feature documentation](docs/README.md) and the [coursework index](reference/lab2-carryover/README.md). The earlier technology report is retained in [reference/earlier-tech-report](reference/earlier-tech-report/README.md). The `lab2/` originals are unchanged. Future changes follow the root [WORKFLOW.md](../WORKFLOW.md) and update feature docs in place. The [feature audit](docs/FEATURE_AUDIT.md) records gaps; [task priorities](docs/TASK_PRIORITIES.md) orders remaining work and acceptance criteria. Neither authorises starting all items.

Prisma ORM 6.12 manages the PostgreSQL schema and migration history. The Express runtime continues to use `pg` directly, keeping database access explicit.

The HTTP boundary classes map to the boundary responsibility catalogue and delegate to use-case controls, including the separate lesson-shortlist control and retained centre-based compatibility APIs. Start with [the API guide](docs/API.md) for requests/authentication and [the architecture and traceability guide](docs/ARCHITECTURE.md) for class responsibilities, sequences and Lab 3 requirements.

The [stakeholder access policy](docs/AUTHORIZATION.md) maps parent, centre and administrator permissions to endpoint families. Access tokens identify the user; current database roles, status, revocation and ownership govern protected requests.

See the [directory guide](docs/DIRECTORY_GUIDE.md) for folder definitions, repositories versus gateways, and the mapping to boundary/control/entity terminology.

The [centre registration guide](docs/CENTRE_REGISTRATION.md) covers private drafts, administrator review, decisions, publication and approved-profile edits. Centre and administrator views are available at `/app/workspace` after sign-in.

The latest [hourly-offerings refinement](docs/HOURLY_OFFERINGS.md) adds OneMap address/region autofill and subject-level Group/Individual hourly fees, preserving old monthly data without automatic conversion.

The lesson shortlist/comparison is implemented. **Apply the required lesson migration before running this updated code against a database**; it was applied to the configured Supabase development database on 18 October 2026. See the prominent warning in [WORKFLOW.md](../WORKFLOW.md) and [current verification](docs/SHORTLIST.md#verification-status).

## Prerequisites

- Node.js 24 LTS (use `nvm use` if you have nvm)
- npm
- A Supabase project (needed only for the database connection test)
- TablePlus (optional, used for the first manual connection test)

## Development

```bash
cd lab3
make install
make dev
```

Stop the server from another terminal with `make stop`. This also stops its dev watcher, including servers started by the coding assistant. It checks process ownership before stopping anything. Use `make stop ENV_FILE=.env.production` for a server using the production port settings. Restart with `make dev`.

Open <http://127.0.0.1:3000>. Expected response:

```json
{
  "message": "Hello World",
  "application": "TuitionFinder SG",
  "environment": "development"
}
```

Other endpoints:

- `GET /health` checks the Express process.
- `GET /health/db` checks PostgreSQL after `DATABASE_URL` is configured.
- `/api` describes the API entry point; all application routes use this prefix.

Configure identity using the existing OIDC settings or direct Supabase Auth settings in `.env.example`. Optional live Places requires `GOOGLE_MAPS_API_KEY`; default routing uses the existing OneMap token/account configuration. Set secret values with dotenvx, using the hidden-prompt pattern below. Provider configuration is separate from the PostgreSQL URL. Existing administrators remain in the database; the API never allows public administrator signup. Later administrators can be invited by an existing active administrator.

## Encrypted environment files

`.env` and `.env.production` are committed in encrypted form. Dotenvx stores their private decryption keys in the ignored `lab3/.env.keys` file. Never commit, paste into chat, or send `.env.keys` through Git.

On macOS/Linux with `zsh`, set the development database URL through a hidden prompt so the secret is not echoed or stored in shell history:

```bash
read -s "DATABASE_URL_INPUT?Paste the Supabase connection URI: "
echo
npm exec dotenvx -- set DATABASE_URL "$DATABASE_URL_INPUT"
unset DATABASE_URL_INPUT
```

For production, repeat the hidden prompt and target the production file explicitly:

```bash
read -s "DATABASE_URL_INPUT?Paste the production connection URI: "
echo
npm exec dotenvx -- set DATABASE_URL "$DATABASE_URL_INPUT" -f .env.production
unset DATABASE_URL_INPUT
```

The pre-commit hook runs `dotenvx encrypt` for both files and stages the encrypted results. Installing dependencies runs the Husky setup command that registers the shared hook from `lab3/.husky/`.

## Supabase and TablePlus connection order

1. In the Supabase dashboard, open the project and click **Connect**.
2. Choose **Session pooler** for TablePlus and for local development when your network is IPv4-only. Copy its parameters; do not construct the pooler hostname yourself.
3. In TablePlus, create a PostgreSQL connection and enter the copied host, port `5432`, database, user and your database password.
4. Enable SSL (`Require`). For full certificate verification, download the certificate from Supabase **Database Settings** and configure it as the CA/root certificate in TablePlus.
5. Test the TablePlus connection. After it succeeds, copy the Session pooler URI from Supabase, replace `[YOUR-PASSWORD]`, and percent-encode reserved password characters such as `@`, `#`, `?`, `&`, spaces, `/` or `:`.
6. Store that URI with the development `dotenvx set` command above.
7. Start the app and open <http://127.0.0.1:3000/health/db>. A successful response shows the database name, connected role and server time, but never echoes the password.

Use Supabase's direct connection for a persistent production backend only when its runtime has IPv6 connectivity (or the project has the IPv4 add-on). Otherwise use the Session pooler. Transaction mode on port `6543` is intended for serverless or short-lived connections, not this long-running local Express process.

## Production without Docker

For CI verification commands and isolated database requirements, see
[pipeline verification](pipeline/README.md).

Build and run the compiled service:

```bash
npm ci
npm run check
npm run start
```

`npm run start` loads `.env.production`, sets Express to production mode, and runs `dist/server.js`. In the hosting platform, store `DOTENV_PRIVATE_KEY_PRODUCTION` as a secret rather than copying `.env.keys`. The service listens on `0.0.0.0` and honours the platform's `PORT` environment variable.

Use a long-running Node host or VM with Node.js 24 LTS and a service manager that restarts the process. Terminate HTTPS at the hosting platform or a reverse proxy; do not expose the Node process directly to the public internet.

## Useful commands

| Command                            | Purpose                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------- |
| `make help`                        | List the available Make targets                                           |
| `make install`                     | Install dependencies and register the pre-commit hook                     |
| `make dev`                         | Run Express and React together with automatic reload                      |
| `make check`                       | Type-check, test and build                                                |
| `make test-db`                     | PostgreSQL/HTTP acceptance tests; all synthetic fixtures roll back        |
| `make start`                       | Build and run the production configuration                                |
| `make env-encrypt`                 | Encrypt both committed environment files                                  |
| `make env-decrypt`                 | Decrypt both env files locally; they contain plaintext until re-encrypted |
| `make prisma-validate`             | Validate the Prisma schema and configuration                              |
| `make db-pull`                     | Introspect the current database into `prisma/schema.prisma`               |
| `make db-migrate name=change_name` | Create and apply a development migration                                  |
| `make db-status`                   | Check applied and pending development migrations                          |
| `make db-deploy`                   | Apply committed migrations using `.env.production`                        |
| `make clean`                       | Delete generated build and coverage output                                |
| `npm run dev`                      | Run Express and React together with automatic reload                      |
| `npm test`                         | Run the endpoint tests                                                    |
| `npm run test:e2e`                 | Run full-stack Chromium flows with isolated SQL and synthetic external services; [setup](docs/E2E_TESTING.md) |
| `npm run test:e2e:headed`          | Watch the same browser flows run                                           |
| `npm run typecheck`                | Check TypeScript without emitting files                                   |
| `npm run build`                    | Compile production JavaScript into `dist/`                                |
| `npm run check`                    | Type-check, test and build                                                |
| `npm run start`                    | Run the compiled production configuration                                 |
| `npm run start:local`              | Run the compiled build with the development env                           |
| `npm run env:encrypt`              | Encrypt both committed env files                                          |
| `npm run env:decrypt`              | Decrypt both env files locally                                            |

After using `make env-decrypt`, run `make env-encrypt` before committing. The pre-commit hook also performs this encryption automatically.

## Prisma migrations

The initial domain migration is `20261001072051_initial_domain_model`. It creates the 14 persisted entity types from the entity-class diagram and data dictionary: accounts, parents, child profiles, search preferences, availability slots, tuition centres, sessions, centre drafts, centre registrations, shortlists, shortlist entries, conversations, messages and audit logs.

`20261001074807_backend_access_controls` adds session-revocation/invitation metadata, expected prior ownership for reviews, an infrastructure revoked-token-hash table, and RLS for guarded server-only data access. Apply both migrations for a new environment. RLS does not grant anonymous Data API access to these tables; frontend data requests go through Express.

Search filters, Places snapshots, travel estimates, match results and failure reasons remain transient application types and are intentionally not database tables.

For later schema changes, update `prisma/schema.prisma`, format and validate it, then create a new named migration:

```bash
make prisma-format
make prisma-validate
make db-migrate name=describe_the_change
```

Review and commit both `prisma/schema.prisma` and the generated directory under `prisma/migrations/`. Never edit a migration that has already been applied to a shared database; create a new migration instead.

`make db-pull` is intended for adopting tables that already exist in Supabase. It replaces the schema file with an introspected version, so commit or back up intentional schema edits before using it.

Production uses only committed migrations:

```bash
make db-deploy
```

Do not use `prisma migrate dev` or destructive reset commands against production. Configure the production database URL in `.env.production` before running `make db-deploy`.

## React frontend

Selecting a region highlights its dissolved OneMap/URA 2019 boundary on the map, with no bundled local GeoJSON. See [region boundary sourcing, caching and verification](docs/REGION_BOUNDARIES.md).

The first frontend slice follows the revised Lab 1 mockups. Run `make dev` to start both Express and React in one terminal, then open `http://127.0.0.1:5173/app/`. Ctrl+C stops both; `make stop` also stops both from another terminal. Use `make backend` or `make frontend` to start just one. Production builds are served by Express at `/app/`. Shared state uses typed React context providers; props are limited to reusable components. See [frontend setup, scope and OneMap integration](docs/FRONTEND.md).
