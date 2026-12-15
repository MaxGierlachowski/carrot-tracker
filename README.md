# Carrot Tracker

A personal finance tracker for expenses and income: bank-statement import with
duplicate matching, recurring series, AI categorization, trips, and shared
trackers for couples.

## Stack

| Layer     | Choice                                                                                                                   |
| --------- | ------------------------------------------------------------------------------------------------------------------------ |
| Framework | [Astro 7](https://astro.build/) with SSR (Node adapter), Node 24                                                         |
| UI        | [React 19](https://react.dev/) islands, [shadcn/ui](https://ui.shadcn.com/), [Tailwind CSS v4](https://tailwindcss.com/) |
| Backend   | Self-hosted [PocketBase](https://pocketbase.io/) (auth + SQLite)                                                         |
| Language  | TypeScript, strict                                                                                                       |

The browser never talks to PocketBase directly. React islands call this app's
`/api` routes, which use a server-side PocketBase client; PocketBase's own
collection rules are a second line of defence behind the route checks.

## Quick start

Needs Node 24 (`.nvmrc`; `nvm use` picks it up) and Docker.

```bash
cp .env.example .env          # then fill in the PocketBase admin credentials
docker compose up -d pocketbase
npm install
npm run pb:sync               # create the collections and settings
npm run dev                   # http://localhost:4321
```

Sign up on the landing page. Verification email needs Resend configured; in
development you can mark the account verified from the PocketBase dashboard at
<http://127.0.0.1:8090/_/>.

## Commands

```bash
npm run dev          # dev server
npm run ci           # format, lint, typecheck, test, build -- what CI runs
npm run test         # unit tests (add POCKETBASE_URL to include integration ones)
npm run test:coverage # unit tests with a v8 coverage report in coverage/
npm run e2e          # drive a running app end to end
npm run pb:sync      # apply pocketbase/schema.json
npm run pb:verify    # assert the collection rules isolate trackers
```

## Documentation

- `AGENTS.md` -- canonical guide: layering, conventions, code style, workflow.
- `docs/POCKETBASE.md` -- schema, local setup, Dokploy deployment, and the
  PocketBase behaviours worth knowing before changing anything.
- `docs/archive/` -- historical design notes, kept as a record.

## Deployment

Dokploy builds the root `Dockerfile` and runs it next to a PocketBase service.
The container entrypoint applies the schema on boot, so deploying a commit
brings the database to that commit's schema. See `docs/POCKETBASE.md`.

## License

MIT
