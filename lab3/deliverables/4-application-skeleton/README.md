# Lab 3 Application Skeleton — TuitionFinder SG

This is the Lab 3 **Application skeleton** deliverable (Lab 3 manual §3.4 and §4). The code is not copied here: it stays at the `lab3/` root so the build, the encrypted environment files and the pre-commit hook keep working. This page maps it to the design model.

The AI-generated TODO-only skeleton from §3.3.3 is a separate deliverable, in [`../5-ai-report/`](../5-ai-report/README.md).

## Where the code is

| Folder | Design-model stereotype | What it holds |
|---|---|---|
| [`src/Application.ts`](../../src/Application.ts) | Start-up class | Builds and wires every boundary, control, repository and gateway (CD0) |
| [`src/boundaries/`](../../src/boundaries) | «boundary» | HTTP boundary classes, one per use-case group |
| [`src/controls/`](../../src/controls) | «control» | Use-case logic and coordination |
| [`src/domain/`](../../src/domain) | «entity» records and rules | Typed entity records, enumerations and validation (CD6) |
| [`src/repositories/`](../../src/repositories) | Persistence (DAO) | PostgreSQL data access |
| [`src/gateways/`](../../src/gateways) | External adapters | Supabase/OIDC identity, OneMap and Google |
| [`prisma/`](../../prisma) | Persistent data | Schema and migration history |
| [`frontend/src/`](../../frontend/src) | UI (dialog-map states) | React pages, contexts (providers) and components |
| [`test/`](../../test), [`frontend/test/`](../../frontend/test) | Tests | Backend and frontend tests |

The [directory guide](../../docs/DIRECTORY_GUIDE.md) and the [architecture and traceability guide](../../docs/ARCHITECTURE.md) explain these folders in detail.

## Running it

From `lab3/`:

```bash
make install
make dev
```

Setup, environment files and database migrations are covered in the [main README](../../README.md).
