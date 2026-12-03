# Deployment

This branch has no committed deployment automation. It does not change existing
hosting services, repository settings, or deployment behavior on `main`.

For manual build and database migration commands, see the [Lab 3 README](../README.md).
Run [pipeline verification](README.md) separately before a release. Before applying
production migrations, confirm the target database and review its migration history.
Never use `prisma migrate dev` or reset commands against production.
