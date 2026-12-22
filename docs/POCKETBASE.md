# PocketBase

The app never talks to PocketBase from the browser. React islands call this
app's `/api` routes, those routes use a server-side PocketBase client, and
PocketBase's own collection rules act as a second line of defence behind the
route checks.

## Where the schema lives

`pocketbase/schema.json` is the source of truth: 13 collections with their
fields, indexes and API rules, exactly as PocketBase exports them.

- **Apply it**: `npm run pb:sync` (`scripts/pb-sync.ts`). Idempotent, additive,
  and safe to re-run. It also applies instance settings.
- **Change it**: edit the collections in the dashboard at
  <http://127.0.0.1:8090/_/>, then `npm run pb:build-schema` to re-export and
  commit the result. The build script also re-applies the rules, so it doubles
  as the definition of the authorization model in code.
- **Check it**: `npm run pb:verify` drives a live instance as two real users and
  asserts the rules actually isolate trackers. Run it after any schema change.

The import is additive (`deleteMissing: false`), so a sync never drops a
collection or a field and cannot destroy data on its own. Removing or retyping a
field is a manual dashboard operation followed by a re-export.

## Local development

```bash
cp .env.example .env              # set POCKETBASE_ADMIN_EMAIL / _PASSWORD (8+ chars)
docker compose up -d pocketbase   # builds the image, upserts that superuser
npm run pb:sync
npm run pb:verify                 # optional: rule checks against the instance
npm run dev                       # http://localhost:4321
```

The `pb:*` and `e2e` scripts load `.env` themselves (`node --env-file-if-exists`),
and `astro.config.mjs` loads it into `process.env` for the dev server, so there
is nothing to export by hand. A variable already set in the shell wins.

With PocketBase and the dev server up:

```bash
APP_URL=http://localhost:4321 npm run e2e
node --env-file=.env node_modules/vitest/vitest.mjs run   # repository and route integration tests
```

The route tests (`src/server/routes.test.ts`) call the real API handlers as
throwaway users and mock email. CI runs them, `pb:sync` and `pb:verify` against
a fresh PocketBase 0.40.3 in the `integration` job.

## Backfills

Backfills are scripts, dry run by default, and never run on deploy:

```bash
npm run pb:backfill-trips             # list trips without a tracker and where they would go
npm run pb:backfill-trips -- --apply  # assign those whose creator has exactly one tracker
```

The integration tests need the admin credentials too; export `.env` first
(`set -a; . ./.env; set +a`) or pass them inline.

Port 8090 is bound to loopback only; the dashboard must never be publicly
reachable. Credentials come from `.env` (see `.env.example`), and the container
runs `superuser upsert` on every boot, so changing the password in `.env` and
restarting is enough to rotate it.

`docker compose --profile full-stack up` additionally builds and runs the
production image, which is how to check the container entrypoint end to end.

## Production (Dokploy)

Dokploy builds this repo's root `Dockerfile` and runs it alongside the existing
PocketBase service in the same project. The container entrypoint runs the schema
sync before starting the server, so **deploying a commit brings the database to
that commit's schema**.

Dokploy serves two domains: <https://carrot-tracker.hosting.home.mxgi.io> (web
and API, `PUBLIC_SITE_URL`) and
<https://pocketbase.carrot-tracker.hosting.home.mxgi.io> (PocketBase and its
dashboard, `POCKETBASE_URL`). Previews run on
`*.carrot-tracker.hosting.home.mxgi.io`.

Environment variables to set per Dokploy environment:

| Variable                                                  | Notes                                                                      |
| --------------------------------------------------------- | -------------------------------------------------------------------------- |
| `POCKETBASE_URL`                                          | `https://pocketbase.carrot-tracker.hosting.home.mxgi.io`                   |
| `POCKETBASE_ADMIN_EMAIL` / `POCKETBASE_ADMIN_PASSWORD`    | A superuser on that instance                                               |
| `PUBLIC_SITE_URL`                                         | Also becomes PocketBase's `appURL`, which the verification email link uses |
| `PB_SYNC_ON_BOOT`                                         | `true` to sync on deploy; `false` to leave the instance untouched          |
| `PB_SYNC_SMTP`                                            | Only set to `true` to have the sync configure SMTP from `RESEND_API_KEY`   |
| `PB_SYNC_BACKUP`                                          | `false` skips the pre-deploy backup; see below. Leave unset in production  |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL`                     | Invitation email                                                           |
| `LITELLM_BASE_URL`, `LITELLM_API_KEY`, `LITELLM_MODEL`    | AI categorization defaults                                                 |
| `TYPESAFE_API_KEY`, `TYPESAFE_MODEL`, `TYPESAFE_BASE_URL` | Optional. With a key, Jev categorizes and LiteLLM is the fallback          |
| `SETTINGS_ENCRYPTION_KEY`                                 | Optional. Encrypts stored tracker API keys; see below                      |
| `ALLOWED_HOSTS`                                           | **Build argument.** Hosts the app is served from; see below                |

### Tracker API keys

A tracker owner can pick the AI provider (Auto, LiteLLM or TypeSafe Jev) and
store their own LiteLLM and Jev keys under Settings -> AI; the `LITELLM_*` and
`TYPESAFE_*` variables are the defaults for trackers that do not. The keys are
encrypted at rest in `tracker_settings` with AES-256-GCM (`enc:v1:` prefix),
under a key derived with scrypt from `SETTINGS_ENCRYPTION_KEY`, or from
`POCKETBASE_ADMIN_PASSWORD` when that is unset. Reads try both, so adding
`SETTINGS_ENCRYPTION_KEY` later is safe; changing the admin password without
it makes stored keys unreadable, and owners must enter them again. Keys saved
before encryption are read as clear text and encrypted on their next save. The
API only ever returns whether a key is set and its last four characters.

### Backups before schema changes

Before it imports, the sync compares `schema.json` with the server's
collections (names, types, options, rules and indexes; field ids are ignored,
since the same field can carry a different id on another instance). Only if
something differs does it create a PocketBase backup through the backups API,
named `pre-deploy-<UTC timestamp>.zip` (for example
`pre-deploy-20261215t180844z.zip`: PocketBase allows only `a-z0-9_-` in backup
names). It then deletes the oldest `pre-deploy-*` backups so the newest five
remain. Backups with any other name, such as PocketBase's own scheduled ones,
are never touched. An unchanged schema creates no backup.

If the backup fails, or does not show up in the backup list afterwards, the
sync stops with exit code 1 **before** importing anything, and because the
entrypoint runs with `set -e`, the new container exits instead of serving. The
deploy fails loudly while the database stays exactly on the old schema, never
half-migrated: the collection import itself runs in one PocketBase transaction,
so it applies fully or not at all. Fix the cause (usually disk space for
`pb_data/backups`), then redeploy. To deploy deliberately without a backup, set
`PB_SYNC_BACKUP=false` for that deploy.

The backups live in PocketBase's `pb_data/backups` volume and can be downloaded
or restored from the dashboard (Settings, Backups). Restoring replaces the whole
database and restarts PocketBase.

### Host validation

`ALLOWED_HOSTS` is a **build argument**, not a runtime variable: Astro bakes the
list into the build. It is a comma-separated list of hostnames, and `**.` is a
wildcard for subdomains. The default in `astro.config.mjs` covers the current
deployment and localhost, so nothing needs setting unless the domain changes.

It matters because Astro validates the incoming `Host` against this list, and
with the list empty it validates nothing and falls back to `localhost`. Behind a
reverse proxy every same-origin check then compares the browser's real origin
against `https://localhost` and fails, so sign-out, the statement upload and
every DELETE answer `403 Cross-site ... form submissions are forbidden`. The dev
server builds its URL from the request itself, so this never appears locally or
in the end-to-end suite.

After a deploy, confirm it from the browser console on the deployed site:

```js
await fetch("/api/recurring/zzzzzzzzzzzzzzz", { method: "DELETE" }).then((r) => r.status);
// 404 = the origin check passes. 403 = the host is not in ALLOWED_HOSTS,
// or the proxy is not sending X-Forwarded-Proto.
```

**Preview branches must not point at the production PocketBase.** A preview
deploy runs the same sync, so it would apply an in-progress schema to live data.
Give previews their own PocketBase service, or set `PB_SYNC_ON_BOOT=false`.

Check the deployed PocketBase is v0.23 or newer: the batch API, the `_superusers`
collection and the current field schema all depend on it. Local development is
pinned to the same version in `pocketbase/Dockerfile`.

## Notes that cost time to discover

- **Dates are text, not `date`.** PocketBase's `date` is a UTC datetime and
  echoes `2026-01-15 00:00:00.000Z`, which invites off-by-one bugs in an app
  that thinks in local calendar days. `transaction_date` and the template dates
  are `YYYY-MM-DD` text with a pattern; they still sort and range-filter
  correctly because ISO strings compare correctly in SQLite.
- **There are no column defaults.** Anything Postgres used to default
  (`category_source`, `reconciled`, `status`, `excluded_dates`) is supplied by
  the repository on insert.
- **An empty relation is `""`, not `null`.** Repositories normalize both ways.
- **`maxSelect: 0` is not "unlimited".** It collapses a relation back to single
  valued; a multi-relation needs an explicit ceiling above 1.
- **A rule denial on create is a bare 400**, not a 403, and is only
  distinguishable from a validation failure by its empty error body.
- **The batch endpoint nests errors** under `requests.<i>.response.data`, so a
  unique-index collision inside a batch does not look like one at the top level.
- **The batch is one transaction**: a single duplicate rolls back the whole set,
  which is why bulk insert retries row by row when it hits a collision.
- **Rate limits are per IP**, so PocketBase's own limiter would throttle the
  entire app behind one container. They are off; limits belong in the app.
