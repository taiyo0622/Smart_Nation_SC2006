# Single-environment GitHub and Render setup

Use feature PRs into main and one free Render service backed by one Supabase
project. Hosted staging is removed. GitHub Actions provides disposable native
PostgreSQL fresh-install and upgrade tests instead.

## Protect main

1. GitHub Settings → Rules → Rulesets → New ruleset → New branch ruleset.
2. Name it Protected main; enforcement Active; bypass list empty.
3. Target main. Enable Require a pull request before merging, Restrict deletions,
   Block force pushes and conversation resolution. Leave Restrict updates off.
4. Require one approval if a teammate can review (authors cannot self-approve).
5. After CI first runs, require Checks and build, Browser tests, PostgreSQL
   acceptance, and CI gate. Choose GitHub Actions as source when offered and
   require branches to be up to date before merging.

Private repositories require a supporting GitHub plan. Existing staging rules and
branches can remain unused or be removed manually; this change deletes nothing
remotely. CI now triggers on PRs into main, main pushes and manual dispatch.

## GitHub environments

Optionally create Settings → Environments → production, then set Deployment
branches and tags → Selected branches and tags → branch main. Staging is no
longer needed. Environment protections only govern Actions jobs referencing them;
these CI jobs do not. Render's native gate runs separately. No GitHub app/deploy
secrets or environment reviewer gate are needed.

## Bootstrap CI

Push the workflow, pipeline scripts and render.yaml on a feature branch. Open a
PR into main; the workflow can run from the PR before it exists on main. Verify
all checks, especially native fresh/upgrade tests, then merge. CI runs again on
the actual main commit Render will deploy. Manual workflow dispatch is available
once the workflow is on the default branch.

See [README.md](README.md) for migration baseline selection and limitations.
Schema changes must include new reviewed migrations; never edit applied history.
CI cannot inspect live Supabase drift or prove all real-data transformations safe.

## Prepare Supabase

Use the intended production project, not an accidental development DB. Verify
its committed migration history before deployment. Existing tables without
matching Prisma history need a reviewed baseline; do not blindly migrate them.
Choose a connection reachable from Render and suitable for migrations/persistent
Node: direct where supported, otherwise a session pooler. Keep secrets in Render.

## Provision Render

1. Render → New → Blueprint. Connect GitHub and select this repository.
2. Use Blueprint branch main and path render.yaml.
3. Review one production service: free plan, Singapore, root lab3, branch main,
   and After CI Checks Pass.
4. Supply each sync:false value:

| Variable                  | Value                                                  |
| ------------------------- | ------------------------------------------------------ |
| DATABASE_URL              | Supabase PostgreSQL URI                                |
| SUPABASE_URL              | Supabase project's HTTPS URL                           |
| SUPABASE_PUBLISHABLE_KEY  | Public publishable/anon key                            |
| SUPABASE_SERVICE_ROLE_KEY | Private server-side service-role key                   |
| AUTH_INVITE_REDIRECT_URL  | https://<actual-service-host>/app/invitation           |
| APP_ORIGINS               | https://<actual-service-host> (no path/trailing slash) |

Use the actual Render-assigned hostname. Update origin/redirect values once it is
known, before invitation testing. Configure matching URLs in Supabase Auth.
Optional Render provider variables: GOOGLE_MAPS_API_KEY, MAP_API_TOKEN (or
ONEMAP_TOKEN), ONE_MAP_ACC_EMAIL and ONE_MAP_ACC_PASSWORD. Supabase Auth is assumed.

5. Create only after reviewing green main CI and the target DB. Initial creation
   is a bootstrap action, not an ordinary CI-gated release.
6. Set Blueprint Settings → Auto Sync → No. Configuration syncs can redeploy
   separately from code CI gates; apply reviewed infrastructure changes only
   after their CI passes.
7. Verify service Auto-Deploy is After CI Checks Pass.

The Blueprint installs build dependencies and compiles. Free Render services
lack the paid pre-deploy step, so migrations run at startup:

```sh
node node_modules/prisma/build/index.js migrate deploy && node dist/server.js
```

Failure prevents this new server from starting. The command also runs on restarts
and cold starts; normally no migrations are pending then. SQL may partially apply
before failing unless the migration's transaction protects it. Code rollback does
not undo migrations. Keep changes compatible with the previous application version.
Real Supabase migrations happen on Render startup, never in GitHub CI.

NODE_ENV=production; HOST=0.0.0.0; Render supplies PORT. No encrypted env file or
dotenvx key is used. Health checks use /health/db. No initial admin or seed data is
created; use the app's established bootstrap process. Free hosting sleeps and has
usage limits; this is a coursework/demo setup without paid availability guarantees.

## Release and verify

Feature PR → CI (fresh DB and upgrade tests) → merge main → push CI → Render
builds → real migrations at startup → server starts. Verify /health, /health/db,
/app/, test-account sign-in, search/maps and a representative persisted write.
There is no hosted staging review. Manual deploys, config changes, Blueprint syncs
and initial creation remain administrative operations; avoid release shortcuts.

Editing the Blueprint does not delete deployed services. If old staging resources
already exist, remove their definitions through a reviewed sync, then delete the
unmanaged resources deliberately in Render.

## References

- [GitHub rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository)
- [GitHub environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
- [GitHub PostgreSQL containers](https://docs.github.com/en/actions/tutorials/use-containerized-services/create-postgresql-service-containers)
- [Render Blueprints](https://render.com/docs/blueprint-spec)
- [Render Blueprint sync](https://render.com/docs/infrastructure-as-code)
- [Render deploy commands](https://render.com/docs/deploys)
- [Render free limits](https://render.com/docs/free)
