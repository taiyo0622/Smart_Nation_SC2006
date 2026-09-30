# TuitionFinder SG - Lab 3

Non-Docker TypeScript, Node.js, Express and Supabase PostgreSQL boilerplate for the SC2006 Lab 3 implementation.

Prisma ORM 6.12 manages the PostgreSQL schema and migration history. The Express runtime continues to use `pg` directly, keeping database access explicit while the domain model is still being designed.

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

Build and run the compiled service:

```bash
npm ci
npm run check
npm run start
```

`npm run start` loads `.env.production`, sets Express to production mode, and runs `dist/server.js`. In the hosting platform, store `DOTENV_PRIVATE_KEY_PRODUCTION` as a secret rather than copying `.env.keys`. The service listens on `0.0.0.0` and honours the platform's `PORT` environment variable.

Use a long-running Node host or VM with Node.js 24 LTS and a service manager that restarts the process. Terminate HTTPS at the hosting platform or a reverse proxy; do not expose the Node process directly to the public internet.

## Useful commands

| Command | Purpose |
| --- | --- |
| `make help` | List the available Make targets |
| `make install` | Install dependencies and register the pre-commit hook |
| `make dev` | Run the TypeScript server with watch mode and development env |
| `make check` | Type-check, test and build |
| `make start` | Build and run the production configuration |
| `make env-encrypt` | Encrypt both committed environment files |
| `make env-decrypt` | Decrypt both env files locally; they contain plaintext until re-encrypted |
| `make prisma-validate` | Validate the Prisma schema and configuration |
| `make db-pull` | Introspect the current database into `prisma/schema.prisma` |
| `make db-migrate name=change_name` | Create and apply a development migration |
| `make db-status` | Check applied and pending development migrations |
| `make db-deploy` | Apply committed migrations using `.env.production` |
| `make clean` | Delete generated build and coverage output |
| `npm run dev` | Run the TypeScript server with watch mode and development env |
| `npm test` | Run the endpoint tests |
| `npm run typecheck` | Check TypeScript without emitting files |
| `npm run build` | Compile production JavaScript into `dist/` |
| `npm run check` | Type-check, test and build |
| `npm run start` | Run the compiled production configuration |
| `npm run start:local` | Run the compiled build with the development env |
| `npm run env:encrypt` | Encrypt both committed env files |
| `npm run env:decrypt` | Decrypt both env files locally |

After using `make env-decrypt`, run `make env-encrypt` before committing. The pre-commit hook also performs this encryption automatically.

## Prisma migrations

Define or update models in `prisma/schema.prisma`, format and validate them, then create a named migration:

```bash
make prisma-format
make prisma-validate
make db-migrate name=initial_domain_model
```

Review and commit both `prisma/schema.prisma` and the generated directory under `prisma/migrations/`. Never edit a migration that has already been applied to a shared database; create a new migration instead.

Before the first model and migration are created, `make db-status` exits with “current database is not managed by Prisma Migrate.” That is expected for the new skeleton; the first successful `make db-migrate name=...` initializes Prisma's migration history.

`make db-pull` is intended for adopting tables that already exist in Supabase. It replaces the schema file with an introspected version, so commit or back up intentional schema edits before using it.

Production uses only committed migrations:

```bash
make db-deploy
```

Do not use `prisma migrate dev` or destructive reset commands against production. Configure the production database URL in `.env.production` before running `make db-deploy`.
