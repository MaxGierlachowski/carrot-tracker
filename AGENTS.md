# AGENTS.md

> **This file is the canonical instruction set for this repository.** Tool-specific
> directories (`.claude/`, `.cursor/`, `.opencode/`) only point back here. If you find
> guidance elsewhere that contradicts this file, this file wins.

## Project Overview

Carrot Tracker is a personal finance web app built with Astro 5 (SSR), React 19, Supabase (auth + Postgres), shadcn/ui (new-york style), and Tailwind CSS v4. TypeScript strict mode throughout.

## Build & Dev Commands

```bash
npm run dev          # Start dev server at localhost:4321
npm run build        # Production build to ./dist/
npm run preview      # Preview production build locally
npm run typecheck    # astro check (TypeScript diagnostics)
npm run lint         # ESLint (flat config in eslint.config.js)
npm run format       # Prettier write; format:check verifies
npm run test         # Vitest (src/**/*.test.ts)
npm run ci           # format:check + lint + typecheck + test + build
```

`npm run ci` is what GitHub Actions runs (`.github/workflows/ci.yml`); run it before opening a PR.

PocketBase-related commands (see `docs/POCKETBASE.md`):

```bash
docker compose up -d pocketbase   # local instance on 127.0.0.1:8090
npm run pb:sync                   # apply pocketbase/schema.json + settings
npm run pb:build-schema           # re-export the schema after dashboard edits
npm run pb:verify                 # assert the API rules isolate trackers
```

The repository integration tests skip themselves unless `POCKETBASE_URL` is set,
so `npm run ci` stays hermetic. Run `npm test` with the local instance up to
exercise them.

### Known type-error baseline

`astro check` reports **58 pre-existing errors** (stale generated Supabase types --
`database.types.ts` is missing the `categories` table -- plus number/string id
mismatches). They predate the tooling setup, so `npm run ci` uses
`scripts/typecheck-ratchet.mjs`: the count may fall, never rise. If you fix errors,
lower `BASELINE` in that file. The PocketBase migration should reach 0, after which
`ci` can call `astro check` directly and the ratchet can be deleted.

Do not raise the baseline to get a PR through.

## Project Structure

```
src/
  components/
    react/          # Interactive React components (.tsx)
    ui/             # shadcn/ui primitives (do not edit manually)
    *.astro         # Astro components (static/layout)
  layouts/          # Page layouts (BaseLayout.astro)
  pages/            # File-based routing
    api/            # REST API routes (GET/POST/DELETE handlers)
    auth/           # Auth callback and signout
    dashboard/      # Protected dashboard pages
  hooks/            # Custom React hooks (useCategories)
  lib/              # Utilities, Supabase client, DB types, business logic
  styles/           # global.css (Tailwind v4 config, CSS variables, themes)
  middleware.ts     # Auth middleware (protects /dashboard and /api routes)
supabase/           # Supabase local dev config (config.toml)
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

- **Files**: PascalCase for components (`ExpenseForm.tsx`, `SEO.astro`), camelCase for utilities (`supabase.ts`, `recurring.ts`), kebab-case for pages (`add-expense.astro`).
- **Components**: PascalCase, named exports preferred for sub-components, default exports for page-level components.
- **Variables/functions**: camelCase. Prefix boolean state with `is`/`has` (`isSubmitting`, `hasEndDate`).
- **Types/interfaces**: PascalCase (`ExpenseFormProps`, `Frequency`, `DateRange`).
- **Constants**: camelCase for module-level constants (`protectedRoutes`, `validCategories`).
- **Database columns**: snake_case (`expense_date`, `recurring_expense_id`), matching Supabase schema.

### React Components

- Place components in `src/components/react/`; custom hooks go in `src/hooks/`.
- Do **not** add `"use client"` -- it is a Next.js RSC directive and a no-op in Astro. Hydration is controlled by `client:*` directives in `.astro` templates.
- Use `cn()` from `@/lib/utils` for all dynamic className merging.
- Use shadcn/ui primitives from `@/components/ui/` -- install via `npx shadcn@latest add [component]`.
- Use design token classes (`bg-background`, `text-foreground`, `border-border`), never hardcoded colors.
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
- Validate all user input server-side before database operations.

### Supabase Patterns

- Server-side: use `createSupabaseServerClient(cookies, request)` from `@/lib/supabase`.
- Client-side (React): use `createSupabaseBrowserClient()` from `@/lib/supabase`.
- Access via middleware `locals`: `const { supabase, user } = locals;` in API routes and pages.
- Always check auth (`if (!user)`) at the start of API handlers, even though middleware guards routes.
- Database types are auto-generated in `src/lib/database.types.ts`. Use `Tables<"table_name">`, `TablesInsert<"table_name">`, `TablesUpdate<"table_name">` for typed DB operations.
- Row Level Security (RLS) is enabled -- queries are scoped to the authenticated user.
- **Migrations**: After creating or modifying migration files in `supabase/migrations/`, you MUST apply them using the Supabase CLI. Do NOT leave this for the user to do manually.
  - For local development: `npx supabase migration up`
  - For remote projects: `npx supabase db push` (after linking with `npx supabase link --project-ref <ref>`)
  - Always verify migrations are applied before marking database tasks complete.

### Accessibility

- Use semantic HTML elements (`section`, `nav`, `main`, `button`).
- Add `aria-label` to sections and icon-only buttons.
- Ensure keyboard navigation and visible focus states.
- Use `.sr-only` class for screen-reader-only text.

## Supabase Remote-Only Policy (CRITICAL)

**This project connects to a remote Supabase instance. Local Supabase does NOT need to be running.**

- **Supabase URL**: `https://rodsbfarllbrfyfsgarf.supabase.co`
- **Project ref**: `rodsbfarllbrfyfsgarf`
- **Migrations**: Use `npx supabase db push` to apply migrations to the remote database (after linking with `npx supabase link --project-ref rodsbfarllbrfyfsgarf`).
- **Do NOT** run `npx supabase start` or attempt local Supabase Docker containers.
- **Do NOT** modify `supabase/config.toml` project ID -- it is already set to the remote project.

## Environment Variables

Defined in `.env` (not committed). See `.env.example` for the template. The actual `.env` is pre-configured for this workspace.

Required variables:

```
PUBLIC_SUPABASE_URL=https://rodsbfarllbrfyfsgarf.supabase.co
PUBLIC_SUPABASE_ANON_KEY=<configured>
RESEND_API_KEY=<configured for email>
RESEND_FROM_EMAIL=noreply@carrot-tracker.app
PUBLIC_SITE_URL=https://carrot-tracker.app
```

Additionally, these are needed for Supabase CLI operations (set in environment, not `.env`):

```
SUPABASE_ACCESS_TOKEN=<your-supabase-personal-access-token>
SUPABASE_PROJECT_ID=<your-supabase-project-id>
SUPABASE_SERVICE_ROLE_KEY=<for-admin-scripts-only>
```

The `PUBLIC_` prefix exposes variables to client-side code in Astro.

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

## OpenCode Rules (from .opencode/rules/)

The project has three Cursor rule files that provide additional context:

### project.mdc (applies to all files)

- Use MCP servers (shadcn, Astro, Context7, Supabase) for up-to-date docs.
- Mobile-first responsive design with Tailwind v4 CSS variables.
- Prefer smaller, focused packages; check bundle size before adding dependencies.
- Document complex logic only; do not comment obvious code.

### components.mdc (applies to src/components/\*\*)

- Astro for static/server content; React only for interactive features.
- Every component needs: TypeScript props interface, default values for optional props, responsive design, dark mode support, loading states, error states.
- Use `cn()` for all dynamic class composition.
- Client directives: `client:load` (above fold), `client:visible` (below fold), `client:idle` (low priority), `client:media` (breakpoint-specific).

### seo.mdc (applies to pages/layouts/SEO component)

- Every page must have: unique title (50-60 chars), meta description (150-160 chars), canonical URL, Open Graph tags, Twitter Card tags, JSON-LD structured data.
- Use the `SEO.astro` component on every page.
- Core Web Vitals targets: LCP < 2.5s, INP < 200ms, CLS < 0.1.

## AI Skills (from .opencode/skills/)

The project has specialized AI skills for complex domains:

### supabase-postgres-best-practices

Postgres performance optimization guide with 31 rules across 8 categories:

- Query Performance (indexes, composite indexes, covering indexes, partial indexes)
- Connection Management (pooling, limits, timeouts)
- Security & RLS (row-level security, privileges)
- Schema Design (data types, foreign keys, partitioning, primary keys)
- Concurrency & Locking (transactions, deadlocks, advisory locks)
- Data Access Patterns (batch inserts, pagination, upsert)
- Monitoring & Diagnostics (pg_stat_statements, EXPLAIN ANALYZE)
- Advanced Features (JSONB indexing, full-text search)
