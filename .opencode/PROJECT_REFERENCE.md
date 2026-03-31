# Project Reference for AI Agents

This document provides quick reference information for OpenCode when working on Carrot Tracker.

## Project Identity

- **Name**: Carrot Tracker
- **Type**: Personal finance web application
- **Repository**: https://github.com/MaxGierlachowski/carrot-tracker
- **Primary Workspace**: `/paperclip/workspace/carrot-tracker`

## Quick Facts

| Attribute | Value |
|-----------|-------|
| Framework | Astro 5 (SSR mode) |
| UI | React 19 + shadcn/ui |
| Styling | Tailwind CSS v4 |
| Database | Supabase (PostgreSQL) |
| Auth | Supabase Auth |
| TypeScript | Strict mode |
| Node Version | 18+ |

## Key Commands

```bash
npm run dev        # Dev server at localhost:4321
npm run build      # Production build
npx astro check    # TypeScript diagnostics
```

## Critical File Locations

### Configuration
- `astro.config.mjs` - Astro configuration
- `tsconfig.json` - TypeScript config (strict mode)
- `components.json` - shadcn/ui configuration
- `package.json` - Dependencies and scripts
- `.env` - Environment variables (not committed)
- `.env.example` - Environment template

### Source Code
- `src/pages/` - Routes (Astro file-based routing)
- `src/components/react/` - React components
- `src/components/ui/` - shadcn/ui components
- `src/lib/` - Utilities and Supabase clients
- `src/layouts/` - Page layouts
- `src/middleware.ts` - Auth middleware

### Database
- `supabase/config.toml` - Local Supabase config
- `src/lib/database.types.ts` - Auto-generated Supabase types

### Documentation
- `README.md` - Comprehensive project documentation
- `AGENTS.md` - Code style and development guidelines
- `.opencode/rules/` - AI coding rules
- `.opencode/skills/` - AI skills (e.g., Postgres best practices)
- `.opencode/agents/` - AI agent definitions
- `.opencode/plans/` - Development plans

## Technology Patterns

### Astro + React Integration
```astro
---
// Server-side code
---
<!-- Static content -->
<ReactComponent client:load />
```

### Supabase Client Usage
```typescript
// Server-side
import { createSupabaseServerClient } from '@/lib/supabase';
const { supabase, user } = locals;

// Client-side
import { createSupabaseBrowserClient } from '@/lib/supabase';
const supabase = createSupabaseBrowserClient();
```

### Database Types
```typescript
import type { Tables, TablesInsert, TablesUpdate } from '@/lib/database.types';
type Expense = Tables<'expenses'>;
```

### Component Styling
```tsx
import { cn } from '@/lib/utils';
// Always use cn() for dynamic classes
<div className={cn('base-classes', condition && 'conditional', className)} />
```

## Database Schema Reference

### expenses
| Column | Type | Notes |
|--------|------|-------|
| id | bigint | Primary key |
| user_id | uuid | FK to auth.users |
| expense_date | date | |
| category | text | |
| description | text | |
| amount | numeric | |
| recurring_expense_id | bigint | FK, nullable |
| created_at | timestamptz | |

### incomes
| Column | Type | Notes |
|--------|------|-------|
| id | bigint | Primary key |
| user_id | uuid | FK to auth.users |
| income_date | date | |
| source | text | |
| description | text | |
| amount | numeric | |
| recurring_income_id | bigint | FK, nullable |
| created_at | timestamptz | |

### recurring_expenses / recurring_incomes
| Column | Type | Notes |
|--------|------|-------|
| id | bigint | Primary key |
| user_id | uuid | FK to auth.users |
| category/source | text | |
| description | text | |
| amount | numeric | |
| frequency | text | daily, weekly, biweekly, monthly, quarterly, yearly |
| start_date | date | |
| end_date | date | nullable |
| last_generated_date | date | |
| created_at | timestamptz | |

### bank_statement_entries
| Column | Type | Notes |
|--------|------|-------|
| id | bigint | Primary key |
| user_id | uuid | FK to auth.users |
| statement_id | text | Upload batch ID |
| transaction_date | date | |
| description | text | |
| amount | numeric | Positive = credit, negative = debit |
| matched_expense_id | bigint | FK, nullable |
| matched_income_id | bigint | FK, nullable |
| is_reviewed | boolean | |
| created_at | timestamptz | |

## Common Tasks

### Adding a New Page
1. Create `.astro` file in `src/pages/` (or subdirectory)
2. Use `BaseLayout.astro` for consistent structure
3. Add SEO component with proper meta tags
4. Protect with middleware if needed (adds auth check)

### Adding a New API Route
1. Create `.ts` file in `src/pages/api/`
2. Export typed handlers: `export const GET: APIRoute`, etc.
3. Wrap in try/catch with proper error responses
4. Always check auth: `if (!user) return new Response(...)`
5. Return JSON with `Content-Type: application/json`

### Adding a React Component
1. Create `.tsx` file in `src/components/react/`
2. Add `"use client"` directive if using client-side features
3. Define props interface: `interface ComponentNameProps { ... }`
4. Use `cn()` for className merging
5. Use shadcn/ui primitives from `@/components/ui/`
6. Use design tokens: `bg-background`, `text-foreground`, etc.

### Adding a shadcn/ui Component
```bash
npx shadcn@latest add [component-name]
# or from specific registry:
npx shadcn@latest add @magicui/[component]
```

### Database Changes
1. Use Supabase dashboard or migrations
2. Regenerate types: `supabase gen types typescript ...`
3. Update `src/lib/database.types.ts`

## Environment Variables

Required in `.env`:
```
PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
```

## Error Handling Patterns

### API Routes
```typescript
try {
  // ... logic
} catch (error) {
  console.error('Context:', error);
  return new Response(
    JSON.stringify({ 
      error: error instanceof Error ? error.message : 'Unknown error' 
    }),
    { status: 500, headers: { 'Content-Type': 'application/json' } }
  );
}
```

### Client-Side
```tsx
const [error, setError] = useState<string | null>(null);
// ...
{error && (
  <div className="bg-destructive/15 text-destructive p-4 rounded-lg">
    {error}
  </div>
)}
```

## Accessibility Requirements

- Use semantic HTML (`<section>`, `<nav>`, `<main>`, `<button>`)
- Add `aria-label` to icon-only buttons
- Ensure keyboard navigation
- Use `.sr-only` class for screen-reader-only text
- Visible focus states

## Performance Targets

- LCP < 2.5s
- INP < 200ms
- CLS < 0.1

## MCP Servers Available

When working on this project, use MCP servers for documentation:
- `mcp_shadcn_*` - shadcn/ui components
- `mcp_astro_*` - Astro framework docs
- `mcp_context7_*` - Library documentation
- Supabase MCP - Database operations

## AI Rules Reference

Always follow rules in `.opencode/rules/`:
- **project.mdc** - General project guidelines
- **components.mdc** - Component development
- **seo.mdc** - SEO and performance

## Support Resources

- [Astro Docs](https://docs.astro.build/)
- [React Docs](https://react.dev/)
- [Tailwind CSS](https://tailwindcss.com/)
- [shadcn/ui](https://ui.shadcn.com/)
- [Supabase Docs](https://supabase.com/docs)
