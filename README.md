# Carrot Tracker

A personal finance web application for tracking expenses and income, built with modern web technologies and optimized for AI-assisted development.

## Overview

Carrot Tracker helps singles and couples manage their finances by tracking expenses and income with an intuitive dashboard, bank statement import capabilities, and recurring transaction support.

**Live Demo**: (Deploy to your hosting platform)

## Tech Stack

| Category      | Technology                                                 |
| ------------- | ---------------------------------------------------------- |
| Framework     | [Astro 5](https://astro.build/) with SSR (Node.js adapter) |
| UI Library    | [React 19](https://react.dev/)                             |
| Styling       | [Tailwind CSS v4](https://tailwindcss.com/)                |
| Components    | [shadcn/ui](https://ui.shadcn.com/) (New York style)       |
| Database      | [Supabase](https://supabase.com/) (PostgreSQL + Auth)      |
| Language      | TypeScript (Strict mode)                                   |
| Icons         | [Lucide React](https://lucide.dev/)                        |
| Date Handling | [date-fns](https://date-fns.org/)                          |

## Features

### Core Features

- **Expense Tracking** - Log and categorize expenses with dates, amounts, and descriptions
- **Income Tracking** - Record income sources with recurring support
- **Dashboard Overview** - Visual summary with cards and transaction tables
- **Date Range Filtering** - Filter transactions by custom date ranges
- **Recurring Transactions** - Set up recurring expenses and income with frequency options

### Advanced Features

- **Bank Statement Upload** - Import CSV/Excel bank statements
- **Smart Matching** - Automatically match statement entries to existing transactions
- **Column Mapping** - Flexible CSV column mapping during import
- **Bulk Operations** - Accept multiple matches at once

### Technical Features

- **Authentication** - Secure login via Supabase Auth
- **Row-Level Security** - Data isolation at the database level
- **Responsive Design** - Mobile-first approach with Tailwind CSS
- **Dark Mode** - Full dark mode support via CSS variables
- **Type Safety** - End-to-end TypeScript with auto-generated DB types

## Quick Start

### Prerequisites

- Node.js 18+
- npm or pnpm
- Supabase account (for database and auth)

### Installation

```bash
# Clone the repository
git clone https://github.com/MaxGierlachowski/carrot-tracker.git
cd carrot-tracker

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your Supabase credentials
```

### Environment Variables

Create a `.env` file with:

```env
PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
```

> **Note**: Variables with `PUBLIC_` prefix are exposed to client-side code.

### Supabase CLI Setup

The project uses the Supabase CLI for database migrations and remote management.

> **Note (Linux/Docker-less environments):** The current `supabase` npm package bundles a binary that requires AVX CPU instructions. If you get a `SIGILL` error, use the workaround below.

#### Standard Setup

```bash
# Install Supabase CLI globally
npm install -g supabase

# Add CLI credentials to your .env
echo "SUPABASE_ACCESS_TOKEN=<your-access-token>" >> .env
echo "SUPABASE_PROJECT_ID=<your-project-ref>" >> .env

# Link to the remote project
SUPABASE_ACCESS_TOKEN=<your-access-token> supabase link --project-ref <your-project-ref>

# Verify the link and migrations
SUPABASE_ACCESS_TOKEN=<your-access-token> supabase projects list
SUPABASE_ACCESS_TOKEN=<your-access-token> supabase migration list
```

#### SIGILL Workaround (no AVX CPU / no Docker)

If `supabase --version` crashes with `SIGILL` or `Illegal instruction`, use the bundled Go binary directly:

```bash
# Point the CLI wrapper at the compatible Go binary
export SUPABASE_CLI_BINARY_OVERRIDE="$(npm root -g)/supabase/node_modules/@supabase/cli-linux-x64/bin/supabase-go"
export PATH="$(npm prefix -g)/bin:$PATH"

# Now all supabase commands work normally
SUPABASE_ACCESS_TOKEN=<your-access-token> supabase link --project-ref <your-project-ref>
SUPABASE_ACCESS_TOKEN=<your-access-token> supabase migration list
```

> **Get credentials:** Access token from [supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens). Project ref from your project's Settings → General.

### Development

```bash
# Start dev server at localhost:4321
npm run dev

# Run TypeScript checks
npx astro check

# Build for production
npm run build

# Preview production build
npm run preview
```

## Project Structure

```
carrot-tracker/
├── src/
│   ├── components/
│   │   ├── react/          # Interactive React components (.tsx)
│   │   │   ├── AuthForm.tsx
│   │   │   ├── DashboardContent.tsx
│   │   │   ├── ExpenseTable.tsx
│   │   │   ├── IncomeTable.tsx
│   │   │   ├── SummaryCards.tsx
│   │   │   ├── DateRangePicker.tsx
│   │   │   ├── BankStatementUpload.tsx
│   │   │   ├── ColumnMapping.tsx
│   │   │   ├── EditEntryModal.tsx
│   │   │   └── ...
│   │   ├── ui/             # shadcn/ui primitives (auto-generated)
│   │   └── *.astro         # Astro components (static/layout)
│   ├── layouts/
│   │   └── BaseLayout.astro
│   ├── pages/
│   │   ├── index.astro                    # Landing page
│   │   ├── auth/
│   │   │   ├── callback.astro            # Auth callback handler
│   │   │   └── signout.ts                # Signout endpoint
│   │   ├── dashboard/
│   │   │   ├── index.astro               # Main dashboard
│   │   │   ├── add-expense.astro         # Add expense page
│   │   │   ├── add-income.astro          # Add income page
│   │   │   └── upload-statement.astro    # Bank statement upload
│   │   └── api/
│   │       ├── expenses/                 # Expense CRUD API
│   │       ├── incomes/                  # Income CRUD API
│   │       ├── statements/               # Bank statement API
│   │       └── summary.ts                # Dashboard summary API
│   ├── lib/
│   │   ├── supabase.ts                   # Supabase clients (server/browser)
│   │   ├── database.types.ts             # Auto-generated Supabase types
│   │   ├── utils.ts                      # Utility functions (cn, etc.)
│   │   └── recurring.ts                  # Recurring transaction logic
│   ├── styles/
│   │   └── global.css                    # Tailwind v4 config, CSS variables
│   ├── middleware.ts                     # Auth middleware
│   └── env.d.ts                          # TypeScript environment types
├── supabase/
│   └── config.toml                       # Supabase local dev config
├── .opencode/                            # OpenCode AI configuration
│   ├── plans/                            # Development plans
│   ├── rules/                            # AI coding rules
│   ├── skills/                           # AI skills
│   └── agents/                           # AI agent definitions
├── public/                               # Static assets
├── package.json
├── astro.config.mjs
├── tsconfig.json
├── components.json                       # shadcn/ui config
└── opencode.json                         # OpenCode CLI config
```

## Database Schema

The application uses the following main tables:

### expenses

- `id` (bigint, PK)
- `user_id` (uuid, FK to auth.users)
- `expense_date` (date)
- `category` (text)
- `description` (text)
- `amount` (numeric)
- `recurring_expense_id` (bigint, FK)
- `created_at` (timestamptz)

### incomes

- `id` (bigint, PK)
- `user_id` (uuid, FK to auth.users)
- `income_date` (date)
- `source` (text)
- `description` (text)
- `amount` (numeric)
- `recurring_income_id` (bigint, FK)
- `created_at` (timestamptz)

### recurring_expenses / recurring_incomes

- `id` (bigint, PK)
- `user_id` (uuid, FK)
- `category/source` (text)
- `description` (text)
- `amount` (numeric)
- `frequency` (text: daily, weekly, biweekly, monthly, quarterly, yearly)
- `start_date` (date)
- `end_date` (date, nullable)
- `last_generated_date` (date)
- `created_at` (timestamptz)

### bank_statement_entries

- `id` (bigint, PK)
- `user_id` (uuid, FK)
- `statement_id` (text)
- `transaction_date` (date)
- `description` (text)
- `amount` (numeric, positive for credit, negative for debit)
- `matched_expense_id` (bigint, FK, nullable)
- `matched_income_id` (bigint, FK, nullable)
- `is_reviewed` (boolean)
- `created_at` (timestamptz)

## AI Development Guidelines

This project is optimized for AI-assisted development with OpenCode.

### AI Rules

Located in `.opencode/rules/`:

- **project.mdc** - Project-wide guidelines and MCP server usage
- **components.mdc** - Component development patterns
- **seo.mdc** - SEO and performance optimization

### AI Skills

Located in `.opencode/skills/`:

- **supabase-postgres-best-practices/** - PostgreSQL optimization guide

### MCP Servers

The project uses MCP servers for enhanced AI capabilities:

- **shadcn MCP** - Component registry search and examples
- **Astro MCP** - Framework documentation
- **Context7 MCP** - Library documentation queries
- **Supabase MCP** - Database operations

## Code Style

### TypeScript

- Strict mode enabled
- Use `interface` for component props
- Use `type` for unions and utilities
- Import types with `import type { ... }`
- Path alias: `@/*` maps to `./src/*`

### Imports (Order)

1. Framework/library imports
2. Type-only imports
3. Internal `@/` imports
4. Relative imports (siblings only)

### Formatting

- Double quotes for strings
- Tabs in React components; 2-space in Astro/config
- Trailing commas in multi-line
- Semicolons at end of statements

### Naming

- Files: PascalCase for components, camelCase for utilities
- Components: PascalCase
- Variables/functions: camelCase with `is`/`has` prefixes for booleans
- Database columns: snake_case

### Component Patterns

- Astro for static/server content
- React (`.tsx`) for interactive features only
- Use `cn()` from `@/lib/utils` for className merging
- Client directives: `client:load`, `client:visible`, `client:idle`

## API Routes

All API routes are in `src/pages/api/` and return JSON with proper error handling:

- `GET /api/expenses` - List expenses
- `POST /api/expenses` - Create expense
- `PATCH /api/expenses/[id]` - Update expense
- `DELETE /api/expenses/[id]` - Delete expense
- `GET /api/incomes` - List incomes
- `POST /api/incomes` - Create income
- `PATCH /api/incomes/[id]` - Update income
- `DELETE /api/incomes/[id]` - Delete income
- `POST /api/statements/upload` - Upload bank statement
- `GET /api/statements/add-new` - Get unmatched entries
- `POST /api/statements/accept-matches` - Accept matched entries
- `GET /api/summary` - Dashboard summary data

## Authentication

Authentication is handled via Supabase Auth with middleware protection:

- Protected routes: `/dashboard/*` and `/api/*`
- Auth middleware in `src/middleware.ts`
- Login page at `/` (landing)
- Callback handler at `/auth/callback`
- Signout at `/auth/signout`

## Roadmap

See `.opencode/plans/` for detailed development plans:

- **edit-expenses-income.md** - Edit functionality for transactions
- **statement-upload.md** - Bank statement upload improvements

## Contributing

1. Follow the existing code style
2. Use the AI rules and skills when making changes
3. Test your changes with `npx astro check`
4. Ensure dark mode support for new UI components
5. Add proper TypeScript types

## License

MIT

## Support

For issues and feature requests, please use the GitHub issue tracker.

---

**Built with** ❤️ **and AI assistance**
