# AGENTS.md

> **This file is the canonical instruction set for this repository.** Tool-specific
> directories (`.claude/`, `.cursor/`, `.opencode/`) only point back here. If you find
> guidance elsewhere that contradicts this file, this file wins.

## Project Overview

Carrot Tracker is a personal finance web app built with Astro 7 (SSR) on Node 24, React 19, self-hosted PocketBase (auth + SQLite), shadcn/ui (new-york style), and Tailwind CSS v4. TypeScript strict mode throughout.

## Build & Dev Commands

```bash
npm run dev          # Start dev server at localhost:4321
npm run build        # Production build to ./dist/
npm run preview      # Preview production build locally
npm run typecheck    # astro check (TypeScript diagnostics)
npm run lint         # ESLint (flat config in eslint.config.js)
npm run format       # Prettier write; format:check verifies
npm run test         # Vitest (src/**/*.test.ts)
npm run test:coverage # Vitest with a v8 coverage report in coverage/
npm run ci           # format:check + lint + typecheck + test + build
npm run tokens       # regenerate the web and native stylesheets from the design tokens
```

The native app lives in `app/` (Expo, its own `package.json`); see
`app/README.md`. Run `cd app && npm run ci` when you touch `app/`, `src/lib/`
or `src/shared/`, since the app compiles and tests that shared code too.

`npm run ci` is what GitHub Actions runs (`.github/workflows/ci.yml`); run it before opening a PR.

PocketBase-related commands (see `docs/POCKETBASE.md`):

```bash
docker compose up -d pocketbase   # local instance on 127.0.0.1:8090
npm run pb:sync                   # apply pocketbase/schema.json + settings
npm run pb:build-schema           # re-export the schema after dashboard edits
npm run pb:verify                 # assert the API rules isolate trackers
npm run pb:clear <trackerId>      # wipe one tracker's transactions
npm run e2e                       # drive the running app end to end
```

`npm run e2e` needs both PocketBase and a dev server up; point it at the right
port with `APP_URL=http://localhost:4321 npm run e2e`.

The repository integration tests skip themselves unless `POCKETBASE_URL` is set,
so `npm run ci` stays hermetic. Run `npm test` with the local instance up to
exercise them.

## Project Structure

```
src/
  components/
    react/          # Interactive React islands (.tsx)
    ui/             # shadcn/ui primitives (do not edit manually)
    *.astro         # Astro components (static/layout)
  hooks/            # Custom React hooks
  layouts/          # Page layouts
  lib/              # Pure, client-safe helpers, shared with app/: no DOM, window or Node
    design/         # Design tokens (single source of every colour) and shared tone classes
  pages/            # File-based routing
    api/            # REST API routes
    auth/           # Verification landing page and signout
    dashboard/      # Protected pages
  server/           # SERVER-ONLY. Never import from a component.
    db/             # PocketBase client factories, filter builder, error shapes
    repositories/   # One module per collection; the only place filters are built
    services/       # Business logic: recurring, transfers, matching, ai/, merchants/
    auth.ts         # requireUser, getTrackerId, requireMembership
    http.ts         # json/fail helpers and the handle() error wrapper
    env.ts          # Validated server environment
  shared/           # Wire types and zod schemas, used by routes and components
  middleware.ts     # Auth middleware
app/                # Native Expo app (Android APK). Shares src/lib, src/shared and the tokens
pocketbase/         # Dockerfile + schema.json
scripts/            # Schema sync, verification, e2e
```

## Code Style

### TypeScript

- Strict mode (`"extends": "astro/tsconfigs/strict"`). Never use `any`.
- Use `interface` for component props (named `ComponentNameProps`).
- Use `type` for unions, utility types, and type aliases.
- Import types with `import type { ... }` when importing only types.
- Path alias: `@/*` maps to `./src/*`. Always use `@/` imports for project files.

### Imports (ordering observed in codebase)

1. Framework/library imports (`react`, `astro`, `date-fns`, etc.)
2. Type-only imports (`import type { ... }`)
3. Internal absolute imports using `@/` alias (`@/lib/...`, `@/components/...`)
4. Relative imports (sibling components only, e.g., `./DateRangePicker`)

### Formatting

Formatting is enforced by Prettier (`.prettierrc`) -- run `npm run format`, do not hand-format.

- Double quotes, semicolons, trailing commas, 100-char lines.
- **2-space indentation everywhere** (TS, TSX, Astro, config). Tabs are no longer used.
- Import order is enforced by `simple-import-sort`: framework, then `@/`, then relative.
- No unused imports or variables (ESLint error).

### Naming Conventions

- **Files**: PascalCase for components (`ExpenseForm.tsx`, `SEO.astro`), camelCase for utilities (`recurring.ts`, `utils.ts`), kebab-case for pages (`add-expense.astro`).
- **Components**: PascalCase, named exports preferred for sub-components, default exports for page-level components.
- **Variables/functions**: camelCase. Prefix boolean state with `is`/`has` (`isSubmitting`, `hasEndDate`).
- **Types/interfaces**: PascalCase (`ExpenseFormProps`, `Frequency`, `DateRange`).
- **Constants**: camelCase for module-level constants (`protectedRoutes`, `validCategories`).
- **PocketBase fields**: snake_case (`transaction_date`, `category_source`). Repositories map them to camelCase before the data leaves the server.

### React Components

- Place components in `src/components/react/`; custom hooks go in `src/hooks/`.
- Do **not** add `"use client"` -- it is a Next.js RSC directive and a no-op in Astro. Hydration is controlled by `client:*` directives in `.astro` templates.
- Use `cn()` from `@/lib/utils` for all dynamic className merging.
- Use shadcn/ui primitives from `@/components/ui/` -- install via `npx shadcn@latest add [component]`.
- Use design token classes (`bg-background`, `text-foreground`, `border-border`), never hardcoded colors.
- Colours are defined only in `src/lib/design/tokens.ts`. After changing one, run `npm run tokens`;
  a test fails while `src/styles/tokens.css` or `app/src/theme.css` is stale.
- Code in `src/lib` and `src/shared` also runs in the native app. Keep browser-only code
  (DOM, `window`, `localStorage`) behind a function the app does not call, or in
  `src/components` / `src/hooks`.
- Support dark mode (`.dark` class variant via `tw-animate-css`).
- Cross-component communication via `window.dispatchEvent(new CustomEvent("event-name"))`.
- Icons from `lucide-react`.

### Astro Components & Pages

- Use Astro components for static content, layouts, and SEO-critical content.
- Use React via client directives: `client:load` (immediate), `client:visible` (lazy), `client:idle` (low priority).
- API routes export typed handlers: `export const GET: APIRoute`, `export const POST: APIRoute`.
- API responses always return JSON with `Content-Type: application/json` header.

### Error Handling

- API routes: wrap in try/catch blocks. Return structured JSON errors with appropriate HTTP status codes (400 for validation, 401 for auth, 500 for server errors).
- Use `error instanceof Error ? error.message : "Unknown error"` pattern for catch blocks.
- Log server errors with `console.error("Context:", error)`.
- Client-side: show error/success feedback inline with styled alert divs. Clear success messages after timeout.
- Validate all user input server-side with a zod schema from `@/shared/schemas`.

### Backend Patterns

The browser never talks to PocketBase. React islands call this app's `/api`
routes; those routes use a server-side PocketBase client.

- **Layering**: route -> repository -> PocketBase. A route parses and validates
  input, checks membership, then calls a repository. Routes never build a
  PocketBase filter and never see a raw record.
- **Route shape**: wrap the handler in `handle()` from `@/server/http` so errors
  become predictable JSON. Use `requireUser(locals)`, `getTrackerId(cookies)`
  and `requireMembership(...)` from `@/server/auth` rather than re-checking by
  hand.
- **Validation**: every request body and query string goes through a zod schema
  in `@/shared/schemas`, via `readBody()` or `parse()`.
- **Two clients**: `locals.pb` acts as the signed-in user, so collection rules
  apply. `getAdminPb()` bypasses them and is only for operations the rules
  deliberately forbid: tracker bootstrap, invitation accept, reading the AI key,
  writing `merchants` and `categorization_log`. Never put it in `locals`.
- **Configuration**: read it from `env` in `@/server/env`, which validates
  `process.env` at runtime. Never read server config from `import.meta.env`:
  Astro inlines it at build time, so a secret would be baked into the bundle
  and the deployment's own values ignored.
- **Filters**: build them with `f()` from `@/server/db/filter`, which binds
  values. Never interpolate request data into a filter string.
- **Types**: `@/shared/types` is the single definition of every shape crossing
  the API. Ids are 15-character strings.
- **Schema changes**: edit in the dashboard, run `npm run pb:build-schema` to
  re-export `pocketbase/schema.json`, commit it, then `npm run pb:verify`.

### Accessibility

- Use semantic HTML elements (`section`, `nav`, `main`, `button`).
- Add `aria-label` to sections and icon-only buttons.
- Ensure keyboard navigation and visible focus states.
- Use `.sr-only` class for screen-reader-only text.

## Environment Variables

Defined in `.env`, which is not committed. See `.env.example` for the template
and `docs/POCKETBASE.md` for how each is used.

```
POCKETBASE_URL=http://127.0.0.1:8090
POCKETBASE_ADMIN_EMAIL=<a PocketBase superuser>
POCKETBASE_ADMIN_PASSWORD=<its password>
PUBLIC_SITE_URL=http://localhost:4321
RESEND_API_KEY=<invitation email>
RESEND_FROM_EMAIL=noreply@carrot-tracker.app
LITELLM_BASE_URL / LITELLM_API_KEY / LITELLM_MODEL   # AI categorization
TYPESAFE_API_KEY / TYPESAFE_MODEL / TYPESAFE_BASE_URL # optional: Jev categorizes, LiteLLM falls back
SETTINGS_ENCRYPTION_KEY   # optional: encrypts stored tracker API keys (default: derived from the admin password)
```

None carry a `PUBLIC_` prefix except `PUBLIC_SITE_URL`, so Astro keeps them
server-side. Nothing sensitive reaches the client bundle.

## Names and domains

- **Identifiers** are kebab-case: `carrot-tracker` (likewise `bunny-basket`, `burrow-cinema`,
  `bunny-sip`, `agentbox`). This covers packages, file names, build artifacts and URLs.
- **Displayed names** have a space: "Carrot Tracker" (likewise "Bunny Basket", "Burrow Cinema",
  "Bunny Sip", "Agentbox"). This covers the UI, the docs, the App Store and Google Play, in German
  too: "Carrot Tracker Konto", without hyphens.
- **Domains** are `<identifier>.hosting.home.mxgi.io`: <https://carrot-tracker.hosting.home.mxgi.io>
  for web and API, <https://pocketbase.carrot-tracker.hosting.home.mxgi.io> for PocketBase. Shared
  services: <https://support.hosting.home.mxgi.io> (Chatwoot) and
  <https://analytics.hosting.home.mxgi.io> (OpenPanel, used by the mobile app only, see
  `docs/analytics.md`).

Exceptions, do not rename them:

- The bundle ID and Android package `io.mxgi.carrottracker`: the stores never allow a change.
- The app scheme `carrottracker://`: published builds register it, and the server sends bank
  connections back to it.
- Keys stored on devices (`carrot-session`, `carrot-theme`, `carrot-language`,
  `carrot-budget-seen`, `carrot:budget-seen`, `carrot:budget-notes`): renaming one signs people out
  or loses their settings.
- `CarrotTracker.xcworkspace` and its scheme in `ios.yml`: `expo prebuild` generates the name.
- The sender domain in `RESEND_FROM_EMAIL`: it is verified at Resend and is no Dokploy route.

## Git Workflow

**IMPORTANT**: All changes to the repository must follow proper git workflow:

### -1. ABSOLUTE REPOSITORY BOUNDARY — NEVER OPEN PRs ON PAPERCLIP (CRITICAL)

**ALL pull requests MUST be opened on the carrot-tracker repository ONLY.**

- **Allowed remote**: `origin` (`https://github.com/MaxGierlachowski/carrot-tracker.git`)
- **FORBIDDEN remotes**: `paperclipai/paperclip` or any repository other than carrot-tracker
- **NEVER** run `gh pr create --repo paperclipai/paperclip` or any command targeting the Paperclip repository
- **NEVER** push branches to the Paperclip repository
- **ALWAYS** verify `git remote -v` shows `origin` pointing to `github.com/MaxGierlachowski/carrot-tracker` before creating any PR
- If you are unsure which repository you are in, run `git remote -v` and confirm before proceeding

Violating this rule will result in changes being applied to the wrong codebase, which wastes time and corrupts unrelated projects.

### 0. ALWAYS Pull Latest Main First (CRITICAL)

**Before creating any feature branch, you MUST pull the latest state of main.**

```bash
git checkout main
git pull origin main
```

**Failure to do this will result in branches based on stale code, broken merges, and wasted work.** This is the #1 cause of invalid PRs. Never skip this step. If you are not on main or your local main is behind origin, STOP and pull before branching.

1. **Create a feature branch** from the freshly pulled main:

   ```bash
   git checkout -b feature/descriptive-branch-name
   ```

2. **Make changes and commit** with descriptive messages:

   ```bash
   git add <files>
   git commit -m "type: description of changes"
   ```

   Co-authored-by requirement: `Co-Authored-By: Paperclip <noreply@paperclip.ing>`

3. **Rebase onto main before creating PR** (mandatory):

   ```bash
   git fetch origin main
   git rebase origin/main
   ```

   Resolve any conflicts, then force-push if needed: `git push --force-with-lease`.

4. **Push branch to origin**:

   ```bash
   git push -u origin feature/descriptive-branch-name
   ```

5. **Create a Pull Request via GitHub CLI** (mandatory — not optional):

   ```bash
   gh pr create --title "type: description" --body "Description" --base main --head <branch-name>
   ```

   - Every completed task on a branch **must** end with a PR.
   - Do not mark a task as complete until the PR is created and the URL is confirmed.

6. **Wait for review** before merging to main.

Commit message format: `type: description` where type is one of:

- `feat:` - New feature
- `fix:` - Bug fix
- `docs:` - Documentation changes
- `style:` - Code style changes (formatting, no logic change)
- `refactor:` - Code refactoring
- `test:` - Adding tests
- `chore:` - Maintenance tasks

## Web and app stay in sync

The web app and the native app (`app/`, Android now, iOS later) are one
product. Every feature ships on both in the same pull request.

- **One list of screens**: `src/lib/navigation.ts` names every screen with its
  web page and its app route. The web sidebar, the settings menu and the app's
  tabs and More list all read from it. A new screen starts there.
- **Logic lives in `src/lib`**: labels, validation, request bodies, totals and
  the API calls behind an action (for example `budgetView.ts`,
  `categoryActions.ts`, `bulk.ts`, `signUp.ts`). Web and app components only
  lay these out, so wording and rules cannot drift apart.
- **Mirrored components**: a web component in `src/components/react/` has an
  app twin in `app/src/components/` (or a screen) with the same name where it
  makes sense (`BudgetMeter`, `BudgetCheckCard`, `SurpriseField`, ...). Colours
  and tone classes come from `src/lib/design/`.
- **The parity test enforces it**: `src/parity.test.ts` fails when a screen has
  no page on one side, or when the web calls an `/api` route that the app does
  not (its own code or a `src/lib` module it imports). A route that really is
  web only goes into its `webOnly` list with the reason; keep that list short.
- After changing shared code, run both `npm run ci` and `cd app && npm run ci`.

## Demo mode

App reviewers and visitors open the whole app without an account: "Try the demo" on the
sign in screen, `carrottracker://demo` (`?screen=budgets` for a screen) or `/demo` on the web.

- `src/lib/demo/` stands in for `fetch` in the API client and answers every `/api` call from
  made-up data on the device. No server is asked, and `/api` stays closed to demo visitors.
- A new or changed API route needs its answer in `src/lib/demo/routes.ts`, built on the same
  schemas and `src/lib` rules as the real one. `src/parity.test.ts` fails when one is missing;
  what needs a bank or an email goes into its `notInDemo` list and says so to the visitor.
- A new screen should have something to show: add it to `src/lib/demo/seed.ts`, in English and
  German, with invented names only.
- Pages find their tracker with `currentTracker()` from `@/server/currentTracker`, which knows
  the demo.

## German and English

Every text people see exists in English and German, on the web, in the app and in
messages from the server.

- The English text is the key: `t("Save changes")` from `@/lib/i18n`, with values as
  `t("Delete {name}?", { name })` and counts as `tn("{count} booking", "{count} bookings", n)`.
  Translate whole sentences, never pieces glued together. `tRich()` places elements in one.
- Add the German text to `src/lib/i18n/de.ts`. `src/i18n.test.ts` fails when one is missing,
  unused or has other placeholders.
- In module constants use `msg("...")` and call `t()` where the text is shown: the language is
  not known while a module loads.
- Routes throw errors in English and `fail()` translates them; a message with values uses `t()`
  where it is thrown. Text stored in the database stays English and is translated when shown.
- Format dates with `@/lib/format`. AI prompts and the MCP tools stay English.
- The web keeps the choice in the `language` cookie, the app in secure storage. Without one, the
  browser or the device decides.

## Product analytics

The mobile app sends usage events to OpenPanel, only after the user agrees (`app/src/lib/analytics.ts`).
`docs/analytics.md` lists every event and the store privacy answers. Never send amounts, balances,
budgets, categories, descriptions, merchants, banks, account or trip names, server addresses or
anything else people type. A new event goes into that list; new kinds of data also into the privacy
policy (`src/components/legal/Privacy*.astro`).

## Component and page conventions

Folded in from the per-tool rule files, which now only point back here.

**Components**

- Astro for static and server-rendered content; React only where interaction is
  needed.
- Every component takes a typed props interface, with defaults for optional
  props, and handles its loading and error states.
- Compose classes with `cn()`; use design tokens, never hardcoded colours; keep
  dark mode working.
- Hydrate with the cheapest directive that works: `client:visible` or
  `client:idle` before `client:load`.

**Pages and SEO**

- Use the `SEO.astro` component on every page: unique title, meta description,
  canonical URL, Open Graph and Twitter tags.
- Core Web Vitals targets: LCP under 2.5s, INP under 200ms, CLS under 0.1.

**Dependencies**

- Prefer smaller, focused packages, and check the bundle cost before adding one.
- Comment the non-obvious only. Explain why, not what.
