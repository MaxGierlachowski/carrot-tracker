# Design changes: redesign

Source: Doop canvas "Carrot Tracker" (id `49B7d0xvkU`), page `feature/redesign` (page id `mSkuxL8Dwt`), compared against page `main` (`49B7d0xvkU:page1`). Read on 2026-12-15. Brief frame: `BRIEF · redesign` (`1De6UdDpMn`), based on main @ `765eb58`.

Goal: Redesign the whole Carrot Tracker. Better accessibility (WCAG AA contrast, visible 2px focus ring, 40px desktop and 44px mobile touch targets, visible labels on every field, meaning never carried by colour alone, so amounts are always signed), clearer navigation (desktop sidebar, mobile tab bar with a center plus button) and a calmer look (black/ink primary, carrot orange accent, Geist instead of Inter). Stays shadcn/ui new-york plus Tailwind v4. New shadcn primitives needed: `npx shadcn@latest add sidebar sheet toggle-group dropdown-menu` (dropdown-menu already exists), plus the `@fontsource/geist` and `@fontsource/geist-mono` packages.

Out of scope: data model, API routes and business logic. The exceptions are the approved new features listed under "New features", which need small API additions. No existing function is removed; each one moves somewhere (see "Where every existing function moves"). UI copy stays English.

Approval status: **every frame on the branch, including the brief, is in status `Draft`.** None is in the Approved category. The user approved the decisions listed in the brief in conversation, but the frames themselves have not been signed off in Doop.

Element IDs stable: **no.** The branch screens were rebuilt from scratch, not copied from main, so this document describes each screen as a full spec rather than as an element-by-element diff.

Screenshots: the Doop image host (`doop.hosting.home.mxgi.io`) is blocked by this environment's network proxy (HTTP 403), so no PNGs were saved. Open each frame in Doop by its id instead: `/c/49B7d0xvkU?frame=<frame id>`.

---

## Overview

| Screen                                | Type    | main frame                                | Branch frame id | Repo route / component                                                                                                                                                            |
| ------------------------------------- | ------- | ----------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview (Tracker), desktop           | changed | Tracker · Desktop `wSCSV-2iek`            | `WmElsT-MWl`    | `/dashboard/tracker` (`/dashboard` redirects here): `src/pages/dashboard/tracker.astro`, `TrackerContent.tsx`, `SummaryCards.tsx`, `TransactionList.tsx`, `DashboardLayout.astro` |
| Overview (Tracker), mobile            | changed | Tracker · Mobile `KkSmLmKG5R`             | `zHJbNHS_uq`    | same as above, below `lg`                                                                                                                                                         |
| Add transaction, desktop (dark)       | changed | Add Expense · Desktop · Dark `MaOQqoF_c9` | `qzB2KiJ3vO`    | `/dashboard/add-expense` and `/dashboard/add-income`: `src/components/forms/TransactionForm.tsx`                                                                                  |
| Add transaction, mobile sheet         | new     | –                                         | `zheLALBF9r`    | new Sheet opened from the MobileTabBar plus button. It reuses `TransactionForm.tsx`                                                                                               |
| Transactions, desktop                 | new     | –                                         | `NLXbNSYNHb`    | `/dashboard/transactions`: `TransactionList.tsx`, `TransactionFilters.tsx`                                                                                                        |
| Edit transaction, series scope dialog | new     | –                                         | `sQH23xtYDG`    | `EditTransactionModal.tsx` / `EditEntryModal.tsx` (API `PATCH /api/transactions/[id]?mode=single\|future\|all` already exists)                                                    |
| CSV import, step 3 review             | new     | –                                         | `YYc9jXF-7v`    | `/dashboard/upload-statement`: `BankStatementUpload.tsx`, `ColumnMapping.tsx`                                                                                                     |
| Recurring                             | new     | –                                         | `qYokh-fOQ0`    | `/dashboard/recurring`: `RecurringSeriesList.tsx`                                                                                                                                 |
| Statistics                            | new     | –                                         | `VPYIEIyBCd`    | `/dashboard/statistics`: `StatisticsContent.tsx`, `CategoryBarChart.tsx`, `AccuracyTrendChart.tsx`                                                                                |
| Trips                                 | new     | –                                         | `pZSF-v4YX-`    | `/dashboard/trips`: `TripsGrid.tsx`                                                                                                                                               |
| Trip detail                           | new     | –                                         | `2G48UbOtJ7`    | `/dashboard/trips/[id]`: `TripDetail.tsx`                                                                                                                                         |
| Settings · Members                    | new     | –                                         | `zc3J-oWy1q`    | `/dashboard/settings`: `TrackerSettings.tsx` (members tab)                                                                                                                        |
| Settings · Bank sync                  | new     | –                                         | `x7nY4DhIZQ`    | `/dashboard/settings`: `BankConnectionsPanel.tsx` (today in the "integrations" tab)                                                                                               |
| Settings · AI and Claude              | new     | –                                         | `9AYEjNeAg6`    | `/dashboard/settings`: `TrackerSettings.tsx` (ai tab), `ClaudeConnectPanel.tsx`                                                                                                   |
| Settings · Admin and data             | new     | –                                         | `nuWWAlx2G5`    | `/dashboard/settings`: `MerchantBackfillPanel.tsx`, plus Clear All Data moved here from `TransactionList.tsx`                                                                     |
| Sign in                               | new     | –                                         | `oHGzco9MuG`    | `/` (`src/pages/index.astro`): `AuthForm.tsx`                                                                                                                                     |
| Brief                                 | –       | –                                         | `1De6UdDpMn`    | –                                                                                                                                                                                 |

Main frames without a branch counterpart: none. All three main frames have a "changed" partner.

The brief lists all 17 screen frames, and there are no extra frames on the page that it leaves out.

### Where every existing function moves (from the brief)

| Today                                                                       | In the redesign                                                                                                      |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| DashboardHeader (title, email, invitations bell, Sign out), TrackerSwitcher | AppSidebar: tracker switcher at the top, invitations and user menu at the bottom. Mobile: MobileHeader               |
| FloatingBottomNav (Tracker, Statistics, Trips)                              | Desktop: AppSidebar with every section. Mobile: MobileTabBar (Overview, Bookings, Add, Statistics, More)             |
| Header buttons Upload, Recurring, Add Income, Add Expense                   | Sidebar items Import CSV and Recurring, plus one Add transaction button with an Expense/Income switch                |
| AccountSwitcher, DateRangePicker                                            | FilterBar (period with previous/next, account). Creating and editing accounts moves to Settings · Accounts           |
| Re-categorize, AI banner, CategorySwitcher, source markers M/AI/MCH         | Transactions page header, AiBanner v2, CategoryChip with the source in words                                         |
| Clear All Data                                                              | Settings · Admin and data · Danger zone, confirmed by typing the tracker name                                        |
| Edit, Delete, Convert to recurring, Type conversion, Transfer details, Trip | Row menu (…) in TxRow v2, plus the multi-select bar                                                                  |
| Series scope (only this, future, all)                                       | Radio cards in the edit dialog                                                                                       |
| CSV upload, column mapping, matching                                        | 3-step stepper with a per-row result badge                                                                           |
| Settings tabs General, Members, Integrations, AI, Admin                     | Vertical SettingsNav: General, Members, Accounts, Bank sync, AI categorization, Connect Claude (MCP), Admin and data |
| Auth Login/Signup tabs, /privacy, /terms                                    | Sign in page with a Segmented control and the links in the footer                                                    |

---

## Tokens

These are the final values for `src/styles/global.css`. The redesign introduced `--next` variants in Doop. In code, those values **replace** the shadcn variables directly. Hex values are sRGB approximations of the oklch values, for reference only. Write the oklch values into the CSS.

### Changed shadcn variables

| CSS variable                                | old light                               | old dark                          | **new light**                                  | **new dark**                     | Doop token                                                                            |
| ------------------------------------------- | --------------------------------------- | --------------------------------- | ---------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------- |
| `--background`                              | oklch(0.99 0 0) #fcfcfc                 | oklch(0.15 0.006 106.423) #0b0b09 | **oklch(0.985 0.002 75)** #fbfaf9              | **oklch(0.16 0.004 56)** #0f0d0c | `--color-background--next`                                                            |
| `--primary`                                 | oklch(0.55 0.15 240) #0079bf            | oklch(0.7 0.15 240) #26a9f1       | **oklch(0.21 0.006 56)** #1b1816               | **oklch(0.97 0.003 56)** #f7f5f3 | `--color-primary--next`                                                               |
| `--primary-foreground`                      | oklch(0.98 0 0)                         | oklch(0.15 0.006 106.423)         | **oklch(0.985 0.002 75)** #fbfaf9              | **oklch(0.21 0.006 56)** #1b1816 | `--color-primary-foreground--next`                                                    |
| `--muted-foreground`                        | oklch(0.45 0.006 106.423) #555552       | oklch(0.65 0.006 106.423) #8f8f8b | **oklch(0.44 0.008 56)** #56514e               | **oklch(0.72 0.008 56)** #a9a3a0 | `--color-muted-foreground--next`                                                      |
| `--border`                                  | oklch(0.9 0.006 106.423) #dededa        | oklch(0.25 0.006 106.423) #22221f | **oklch(0.9 0.004 56)** #e0dddb                | **oklch(0.3 0.006 56)** #302d2b  | `--color-border--next`                                                                |
| `--input`                                   | oklch(0.9 0.006 106.423)                | oklch(0.25 0.006 106.423)         | **oklch(0.64 0.006 56)** #8f8b89 (3:1 on card) | **oklch(0.52 0.006 56)** #6c6866 | `--color-input--next`                                                                 |
| `--ring`                                    | oklch(0.55 0.15 240), used at 50% alpha | oklch(0.7 0.15 240)               | **oklch(0.6 0.19 42)** #d84b00, **solid**      | **oklch(0.76 0.15 52)** #fa934e  | `--color-ring--next`                                                                  |
| `--destructive`                             | oklch(0.577 0.245 27.325) #e7000b       | oklch(0.704 0.191 22.216) #ff6467 | **oklch(0.505 0.213 27.5)** #c10007            | **oklch(0.76 0.15 22)** #ff8785  | Button v2 destructive uses `--color-expense--next` (see open question 6 on dark text) |
| `--chart-1`                                 | oklch(0.646 0.222 41.116)               | oklch(0.488 0.243 264.376)        | **oklch(0.66 0.19 42)** #ed5f18                | **oklch(0.74 0.16 50)** #f98942  | `--color-chart-1--next` (= brand)                                                     |
| `--chart-2`                                 | oklch(0.6 0.118 184.704)                | oklch(0.696 0.17 162.48)          | **oklch(0.58 0.1 185)** #0d8d82                | **oklch(0.72 0.11 185)** #3dbbae | `--color-chart-2--next`                                                               |
| `--chart-3`                                 | oklch(0.55 0.15 240)                    | oklch(0.7 0.15 240)               | **oklch(0.52 0.14 260)** #3566b8               | **oklch(0.7 0.13 260)** #6e9eef  | `--color-chart-3--next`                                                               |
| `--chart-4`                                 | oklch(0.828 0.189 84.429)               | oklch(0.627 0.265 303.9)          | **oklch(0.76 0.15 85)** #dca81c                | **oklch(0.82 0.14 85)** #eebc4a  | `--color-chart-4--next`                                                               |
| `--chart-5`                                 | oklch(0.769 0.188 70.08)                | oklch(0.645 0.246 16.439)         | **oklch(0.55 0.16 340)** #ab448e               | **oklch(0.72 0.14 340)** #de80c0 | `--color-chart-5--next`                                                               |
| `--sidebar`                                 | oklch(0.98 0 0)                         | oklch(0.2 0.006 106.423)          | **oklch(0.965 0.003 75)** #f5f3f1              | **oklch(0.13 0.004 56)** #080706 | `--color-sidebar`                                                                     |
| `--sidebar-foreground`                      | –                                       | –                                 | = `--foreground`                               | = `--foreground`                 |                                                                                       |
| `--sidebar-primary` / `-primary-foreground` | blue                                    | blue                              | = new `--primary` / `--primary-foreground`     | same                             |                                                                                       |
| `--sidebar-accent`                          | oklch(0.96 0.006 106.423)               | oklch(0.25 0.006 106.423)         | unchanged (hover fill = `--muted`)             | unchanged                        |                                                                                       |
| `--sidebar-border`                          | old border                              | old border                        | = new `--border`                               | = new `--border`                 |                                                                                       |
| `--sidebar-ring`                            | blue                                    | blue                              | = new `--ring`                                 | = new `--ring`                   |                                                                                       |

Unchanged: `--foreground` oklch(0.2 0.006 106.423) #161613 / dark oklch(0.98 0 0) #f8f8f8, `--card` and `--popover` oklch(1 0 0) / dark oklch(0.2 0.006 106.423) #161613, `--muted`, `--secondary` and `--accent` oklch(0.96 0.006 106.423) #f2f2ee / dark oklch(0.25 0.006 106.423) #22221f. Their `-foreground` pairs also stay the same. `--radius: 0.5rem` also stays: the existing calc scale already gives sm 4px, md 6px, lg 8px, xl 12px and 2xl 16px, which match the Doop tokens.

### New variables

Add these to `:root` and `.dark`, and register each in `@theme inline` as `--color-<name>: var(--<name>)` so that `bg-brand`, `text-income`, `bg-ai-soft` and similar classes work.

| CSS variable        | light                             | dark                              | Use                                                                                     |
| ------------------- | --------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------- |
| `--brand`           | oklch(0.66 0.19 42) #ed5f18       | oklch(0.74 0.16 50) #f98942       | Carrot orange: logo, active nav icon, chart-1, invitation dot. Never body text on white |
| `--brand-soft`      | oklch(0.955 0.035 60) #ffebd9     | oklch(0.29 0.06 45) #432010       | Tracker avatar, selected row, brand badge, count pill                                   |
| `--brand-ink`       | oklch(0.48 0.14 40) #9c3a11       | oklch(0.86 0.09 60) #fdc495       | Text and icons on brand-soft (5:1)                                                      |
| `--expense`         | oklch(0.505 0.213 27.5) #c10007   | oklch(0.76 0.15 22) #ff8785       | red-700 / red-300                                                                       |
| `--income`          | oklch(0.527 0.154 150) #008235    | oklch(0.8 0.17 152) #56dc85       | green-700 / green-300                                                                   |
| `--transfer`        | oklch(0.488 0.217 264) #1b4ed8    | oklch(0.79 0.12 254) #83beff      | blue-700 / blue-300. Blue now only means transfer                                       |
| `--warning`         | oklch(0.555 0.163 49) #bb4d00     | oklch(0.84 0.16 84) #fbc031       | amber-700 / amber-300                                                                   |
| `--ai`              | oklch(0.496 0.24 302) #7f20cf     | oklch(0.8 0.13 305) #d1a8ff       | purple-700 / purple-300                                                                 |
| `--expense-soft`    | oklch(0.965 0.02 25) #ffefed      | oklch(0.27 0.06 25) #3f1917       | Expense icon tile, error surfaces                                                       |
| `--income-soft`     | oklch(0.965 0.03 150) #e6fae9     | oklch(0.27 0.05 150) #122d19      | Income tile, success surfaces                                                           |
| `--transfer-soft`   | oklch(0.965 0.02 260) #ecf4ff     | oklch(0.27 0.05 260) #18263f      | Transfer tile and badge                                                                 |
| `--ai-soft`         | oklch(0.965 0.02 305) #f6f0ff     | oklch(0.27 0.06 305) #2d1e3e      | AI banner, AI badge, AI suggestion chip                                                 |
| `--warning-surface` | oklch(0.987 0.022 95.277) #fffbeb | oklch(0.279 0.077 45.635) #461901 | Warning badge fill (existing Doop token, new in code)                                   |

### Typography, spacing and focus

- Font: `--font-sans: "Geist", "Inter", system-ui, sans-serif` and `--font-mono: "Geist Mono", ui-monospace, monospace`, both in `@theme`. Replace `@import "@fontsource/inter/index.css"` with Geist (weights 400, 500, 600, 700) and Geist Mono (400). Remove the hard-coded Inter stack on `body`. Use mono only for IBANs, tokens and `<kbd>`. Amounts use sans with `tabular-nums`.
- Type scale (Tailwind defaults match): `text-xs` 12px, `text-sm` 14px, `text-base` 16px, `text-lg` 18px, `text-xl` 20px (section titles on mobile), `text-2xl` 24px (KPI numbers), `text-3xl` 30px (page titles and the hero balance). The 10px `text-2xs` is no longer used. Page titles use `font-semibold tracking-[-0.02em] leading-[1.15]`.
- Weights: 400, 500 (labels, buttons, nav), 600 (titles, amounts, active nav), 700 (hero amount only).
- Control heights: `h-10` (40px) on desktop, `h-11` (44px) on mobile. `sm` buttons are 36px.
- Focus: replace `outline-ring/50` in the base layer with `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring` (a solid 2px ring with a 2px offset) on every interactive element.
- Uppercase micro labels (month and day headings): `text-xs font-semibold uppercase tracking-wider` (0.05em).

---

## Components

Doop's v2 components map to repo code as follows. The original components (Button, Badge and the others) stay on the canvas for main. In code you **change the existing file**. You do not add a second copy.

### Button v2 → `src/components/ui/button.tsx`

- default: `bg-primary text-primary-foreground` (now ink). Hover mixes 88% primary with 12% background.
- Heights: default `h-10 px-4`, `sm` `h-9 px-3` (36px), new `lg` `h-11 px-5 text-base`, `icon` `size-10`, new `icon-lg` `size-11`. Radius `rounded-md` (6px), `gap-2`, `text-sm font-medium`, 16px icons.
- outline: `bg-card border-input text-foreground hover:bg-muted`. secondary: `bg-muted hover:bg-border`. ghost: `bg-transparent hover:bg-muted`. destructive: `bg-destructive text-white`, used only in the Danger zone and in confirm dialogs. link: underline with a 4px offset, no padding.
- Focus `outline-2 outline-offset-2 outline-ring`. Disabled `opacity-50 pointer-events-none`. Add a `block`/`w-full` usage for full-width buttons on mobile.
- Icon-only buttons always carry an `aria-label`, with the label text kept as `sr-only`.

### Input v2 → `src/components/ui/input.tsx` + `label.tsx`, plus a new field wrapper

- Build a field pattern, for example a `Field` component in `src/components/ui/field.tsx` or inline `grid gap-1.5`: `Label` (14px, weight 500), then the control, then a hint `<p id="…-hint" class="text-xs text-muted-foreground">` linked with `aria-describedby`.
- Control: `h-10 px-3 rounded-md border border-input bg-card text-sm`. Below `sm`: `h-11 text-base` so iOS does not zoom. Optional 16px muted prefix icon. `tabular-nums`.
- Size `amount`: `h-16 px-4 text-3xl font-semibold` (64px tall, 30px text).
- Invalid state: 2px `border-destructive`, hint text `text-destructive font-medium`, `aria-invalid`.
- Focus: 2px solid ring with a 2px offset.

### Select v2 → `src/components/ui/select.tsx`

- Same field wrapper as Input v2: visible label, a trigger the same height as Input v2 (40px / 44px), `border-input bg-card`, and a 16px muted chevrons-up-down icon. Optional prefix icon.
- `hide-label` variant: the label is `sr-only` (filter bars).

### Segmented → `src/components/ui/tabs.tsx` (TabsList/TabsTrigger restyle) and `toggle-group` for form choices

- Container: `inline-flex gap-0.5 p-[3px] rounded-lg bg-muted text-sm font-medium`. Options: `h-[34px] px-3 rounded-md text-muted-foreground flex-1`.
- Active option: `bg-card text-foreground shadow-[0_1px_2px_rgb(0_0_0/.08),0_0_0_1px_var(--border)]`, a raised card rather than a colour change only.
- `lg` (mobile): options 38px tall, so the control is 44px overall, and it is full width (`block`).
- Use Tabs for view filters (All/Expenses/Income/Transfers, Days/Months, Active/Ended/All, All/Upcoming/Past, Sign in/Create account). Use ToggleGroup `type="single"` for form values (Expense/Income, frequency).

### Badge v2 → `src/components/ui/badge.tsx`

- Base: `h-[22px] px-2 rounded-full text-xs font-medium gap-1`, optional 12px icon (stroke 2.25).
- Tone variants via cva: `neutral` bg-muted text-foreground; `outline` transparent with an inset 1px border-border ring, text-muted-foreground; `expense` bg-expense-soft text-expense; `income` bg-income-soft text-income; `transfer` bg-transfer-soft text-transfer; `ai` bg-ai-soft text-ai; `warning` bg-warning-surface text-warning; `brand` bg-brand-soft text-brand-ink.

### CategoryChip → new `src/components/react/CategoryChip.tsx` (used in TransactionList, the CategorySwitcher trigger and the CSV review)

- Replaces Badge secondary plus `CategorySource` (M/AI/MCH) plus `AiConfidence`.
- Chip: a button, `h-[26px] pl-2 pr-1.5 rounded-md bg-muted text-xs font-medium`, then emoji, name and a 12px chevron-down (muted). Clicking it opens the CategorySwitcher.
- Source text to the right of the chip, `text-xs font-medium`:
  - `ai`: sparkles icon + "AI 94%" in `text-ai`
  - `ai-low` (confidence < 80%): sparkles icon + "AI 61%, check" in `text-warning`
  - `merchant`: "Merchant" in muted text, no icon
  - `manual` / `keyword`: nothing
  - `none`: a dashed `border-input` chip with transparent fill and muted text reading "Add category", no emoji
- The old thresholds were high ≥ 80, medium ≥ 50 and low < 50. The design only distinguishes ≥ 80 (ai) from below 80 (ai-low). See open question 9.

### Amount v2 → `src/lib/format.ts` + new `src/components/react/Amount.tsx`

- `inline-flex gap-1 tabular-nums font-semibold whitespace-nowrap`, 14px, line-height 1.2.
- Always signed: expense "−42,90 €" (U+2212 minus), income "+3.950,00 €", transfer "600,00 €" without a sign but with a 14px lucide `ArrowLeftRight` icon in front.
- Colour: an expense is `text-foreground` (ink) in lists. Pass `tint` to make it `text-expense`. No screen uses tint. Income is `text-income`, transfer is `text-transfer`, neutral is inherit.
- Sizes: `list` 14px/600, `kpi` 24px/600 with -0.02em tracking (20px on mobile 2-column cards), `hero` 30px/700 with -0.03em tracking.
- Add a `formatSignedCurrency(amount, kind)` helper. `Intl` de-DE produces a hyphen-minus, and the design uses U+2212.

### IconTile → new `src/components/react/IconTile.tsx`

- `size-9` (36px) `rounded-lg`, with an 18px lucide icon (stroke 2). The `lg` size is 48px `rounded-xl` with a 22px icon.
- kind: neutral bg-muted text-foreground; expense bg-expense-soft text-expense; income bg-income-soft text-income; transfer bg-transfer-soft text-transfer; ai bg-ai-soft text-ai; brand bg-brand-soft text-brand-ink.
- Lead visual for rows with no merchant logo, KPI cards, settings sections and empty states.

### KpiCard → `src/components/react/SummaryCards.tsx`

- Card: `p-5 rounded-xl border border-border bg-card flex flex-col gap-3`. Header row: label (14px/500 muted) on the left, an IconTile on the right (min-height 20px). Then the value (Amount kpi). Then a footer with an optional trend Badge and a caption (12px muted).
- `hero` variant (Balance): `bg-primary text-primary-foreground rounded-2xl p-6`, no border. Label and caption are primary-foreground at 78% opacity. Value is Amount hero, coloured to inherit.

### TxRow v2 → `TransactionList.tsx` (desktop, `lg` and up)

- Grid columns: `20px | minmax(0,2.2fr) | minmax(0,1.6fr) | minmax(0,1fr) | 72px | 120px | 40px`. That is: checkbox, who (lead plus description), category, account, date, amount, more. `gap-4`, `min-h-[60px] px-4`, `border-b`, 14px text.
- Checkbox 18px, radius 5px, 1.5px `border-input`. Selected row: `bg-brand-soft`, checkbox filled `bg-primary` with a primary-foreground check.
- Who: lead (MerchantIcon md or IconTile) with gap-3, then a stack of the description (500, truncate) and the sub line (12px muted, truncate). Sub line patterns: "REWE · N26 Main", "Netflix · series Netflix, monthly", "N26 Main → N26 Savings" (transfer), "Deutsche Bahn · trip Berlin Weekend", "No merchant found".
- Account and date: muted, truncate. Date is `tabular-nums` in the format "14 Dec". Amount is right-aligned.
- More button: 40×40 ghost, `MoreHorizontal` icon (stroke 2.5), `aria-label="More actions"`. Hover `bg-muted`. Row hover: muted at 60%.
- `compact` variant (overview list): no checkbox, no account column, columns `minmax(0,2.2fr) minmax(0,1.5fr) 64px 110px 40px`.
- Clicking anywhere on the row opens edit.

### TxItem → `TransactionList.tsx` (mobile, below `lg`) and "Coming up" / trip lists

- `flex items-center gap-3 min-h-16 py-2 px-4`. Lead, then text (description 16px/500 truncate; sub 12px muted, for example "🛒 Groceries · N26 Main"), then on the right the amount with an optional meta line (12px/500 `text-ai`, for example "AI 94%").
- A list row, not a card: rows are separated by 1px borders inside a `bg-card` block with top and bottom borders. The whole row is the tap target and opens the edit sheet. Long-press or swipe reveals delete.

### AiBanner v2 → `TransactionList.tsx` (replaces the amber AiSuggestionBanner)

- `rounded-xl bg-ai-soft py-3 pl-4 pr-2 flex items-center gap-3`, `role="status"`. 20px sparkles icon in `text-ai`. Title 14px/600, body 14px muted. Action: an outline-style button at 36px ("Categorize 4", `bg-card`, inset 1px border-input). Dismiss: a 40×40 ghost button with `aria-label="Dismiss"`.
- `stacked` (mobile): wraps, and the action moves to its own line indented 32px.

### Card v2 → `src/components/ui/card.tsx`

- `rounded-xl border border-border bg-card overflow-hidden`, **no shadow**. Header `px-5 py-4 flex justify-between items-center gap-3`: title 16px/600, description 14px muted (2px top margin), action slot on the right. Content `px-5 pb-5`.
- `flush`: content has no padding and the header gets a `border-b` (used for lists and tables).

### AppSidebar → new `src/components/react/AppSidebar.tsx` on `src/components/ui/sidebar.tsx` (`npx shadcn add sidebar`)

- Desktop `lg` and up. Width 256px, `bg-sidebar`, padding 16px vertical and 12px horizontal, 16px gap between groups. shadcn `variant="inset"`: the content area (`SidebarInset`) is a card with `m-2 ml-0 rounded-xl border border-border bg-background`.
- From top to bottom:
  1. Logo row: a 22px carrot SVG (body `fill-brand`, leaf stroke `--income`) and "Carrot Tracker" (16px/600).
  2. Tracker switcher button (the TrackerSwitcher moves here): `p-2 rounded-lg border bg-card`, a 32px `rounded-md bg-brand-soft text-brand-ink` avatar with the initial ("H"), then name (600) "Household" and meta (12px muted) "Shared with Diana", then a chevrons-up-down icon.
  3. Full-width Button v2 default: plus icon + "Add transaction".
  4. Nav group: Overview (house), Transactions (list), Recurring (repeat), Statistics (chart-column), Trips (plane).
  5. Group label "Data" (12px/500 muted), then Import CSV (upload), Bank sync (landmark) with a right-aligned status "Synced 09:12" (12px/400 muted), and Settings (settings).
  6. Footer (`mt-auto`, `border-t`, `pt-3`): Invitations (bell) with a count pill `bg-brand-soft text-brand-ink` 20px tall, then the user row: a 32px round avatar `bg-muted` "M", name "Max" (600) and email (12px muted), and a 40×40 Sign out icon button (log-out) with `aria-label="Sign out"`.
- Nav item: `h-10 px-3 gap-3 rounded-md text-sm font-medium`, 16px icon in muted. Hover `bg-muted`. **Active** item: `bg-card font-semibold shadow-[0_1px_2px_rgb(0_0_0/.06),0_0_0_1px_var(--border)]`, icon in `text-brand`, `aria-current="page"`.

### MobileTabBar → new `src/components/react/MobileTabBar.tsx` (replaces `FloatingBottomNav.tsx`)

- Below `lg`. `fixed inset-x-0 bottom-0`, height 72px plus `env(safe-area-inset-bottom)`, `bg-sidebar border-t`, a 5-column grid, padding `0 8px 8px`, labels 11px/500.
- Items: Overview (house), **Bookings** (list), center **plus button**, Statistics (chart-column), More (menu). See open question 2 on the "Bookings" label.
- Tab: 56px tall, column layout with gap 4, 22px icon, label always visible, `text-muted-foreground`. Active: `text-foreground font-semibold`, icon `text-brand` with stroke 2.4, `aria-current="page"`.
- Center plus button: a 52×52 round button, `bg-primary text-primary-foreground`, `shadow-[0_4px_12px_rgb(0_0_0/.18)]`, `-mt-1.5`, `aria-label="Add transaction"`. It opens the Add transaction sheet.
- More opens a Sheet with Recurring, Trips, Import CSV, Bank sync and Settings.
- Shown on every page, including forms. Hide it while the on-screen keyboard is open.

### MobileHeader → new `src/components/react/MobileHeader.tsx`

- Sticky, 56px, `bg-background`, padding left 12px and right 8px.
- Left: the tracker switcher, a 44px-tall ghost button with a 32px `bg-brand-soft text-brand-ink rounded-md` avatar "H", the name "Household" (16px/600) and a 16px muted chevron-down. It opens a Sheet.
- Right: an invitations bell, a 44×44 round ghost button with `aria-label="Invitations, 1 new"` and an 8px `bg-brand` dot at top 10px / right 11px with a 2px background ring.

### PageHeader → new `src/components/PageHeader.astro`

- `flex items-end justify-between gap-4`. h1 30px/600, -0.02em tracking, line-height 1.15. Description 14px muted, 4px top margin, one line. Actions slot `flex gap-2` on the right.

### FilterBar → refactor of `DateRangePicker.tsx` + `AccountSwitcher.tsx` into one row

- Period group: one bordered `rounded-md border-input bg-card` box holding [‹ 40×38] | [calendar icon + "December 2026" + chevron-down, px-3, 1px border-border dividers left and right] | [› 40×38]. Previous and next step by the length of the selected preset (month, quarter, year or custom range).
- Account button: `h-10 px-3 rounded-md border-input bg-card`, wallet icon + "All accounts" + chevron-down.
- `aria-label="Previous period"` / `"Next period"`. Extra filters go in a slot after these.
- `lg` (mobile): the period group is `flex-1` and the buttons are 44px. In the mobile frame the account button is still present (default text "All accounts").

### SettingsNav → `TrackerSettings.tsx`

- A vertical list, 220px wide on desktop: `h-10 px-3 gap-3 rounded-md text-sm font-medium`, 16px muted icons. Active: `bg-muted font-semibold`, icon in `text-brand`.
- Items: General (sun-like icon), Members (users), Accounts (wallet), Bank sync (landmark), AI categorization (sparkles), Connect Claude (MCP) (plug), Admin and data (triangle-alert).
- Mobile: becomes the settings landing list, and each item opens its own page `/dashboard/settings/<section>`. On desktop use vertical Tabs or the same routes.
- The component description says each item has a one-line hint, but the template draws only icon plus label.

### Unchanged component

- MerchantIcon (`MerchantIcon.tsx`) is reused as is (sizes sm and md).

---

## Screens

Shared desktop shell for every app screen except Sign in: `body bg-sidebar`, then AppSidebar (256px), then `main` with `margin: 8px 8px 8px 0; rounded-xl; border; bg-background; padding: 32px 40px; flex-col` and a 20–24px gap. The breakpoint is **lg = 1024px**: the sidebar shows at `lg` and up, and the MobileHeader plus MobileTabBar show below it. The old `max-w-7xl` container goes away. The content fills the inset.

### Overview (Tracker) · desktop (changed), `WmElsT-MWl`, 1280×1250

Route `/dashboard/tracker`. AppSidebar active = overview. `main` gap 24px.

1. **PageHeader**: title "Overview", description "Household · 1 to 15 December 2026" (tracker name · period). Actions: FilterBar (period "December 2026", account "All accounts"). The FilterBar sits in the header here but below it on Transactions. See open question 4.
2. **KPI row** (`section aria-label="Summary"`): grid `1.25fr 1fr 1fr 1fr`, gap 16px.
   - KpiCard hero: "Balance", value Amount hero neutral "+2.107,63 €", caption "Income minus spending in December". Replaces "Remaining".
   - KpiCard: label "Spent", IconTile expense (arrow-down-right), value Amount kpi expense "−1.842,37 €", trend Badge income "12% less" with an arrow-down-right icon, caption "vs. 2.104,10 € in November". Replaces "Total Spent". The comparison with the previous period is new data.
   - KpiCard: "Income", IconTile income (arrow-up-right), "+3.950,00 €", caption "2 bookings, salary on 1 Dec".
   - KpiCard: "Transferred", IconTile transfer (arrow-left-right), Amount transfer "600,00 €", caption "Between your own accounts, not counted".
3. **Two cards**, grid `1.6fr 1fr`, gap 16px. **Both new** (see New features):
   - Card v2 "Where the money went", description "Top categories this period", action Button outline sm "Open statistics" (links to `/dashboard/statistics`). Content: rows with gap 14px, each row `flex items-center gap-3 text-sm`: a 150px label (emoji + name), an 8px-tall `rounded-full bg-muted` track with a fill (chart-1 to chart-4 for the top 4, `--input` for the rest), and a 90px right-aligned `tabular-nums font-semibold` amount. Rows: 🛒 Groceries 612,40 €; 🏠 Rent 480,00 €; 🚗 Transportation 231,80 €; 🍕 Food & Dining 186,15 €; "6 more" (muted label) 332,02 €.
   - Card v2 flush "Coming up", description "Recurring bookings in the next 14 days", action Button outline sm "All series" (links to `/dashboard/recurring`). Content: TxItems (no meta): Spotify Family "Tomorrow · monthly" −17,99 €; Netflix Standard "18 Dec · monthly" −13,99 €; Rent Leopoldstraße (neutral IconTile, house icon) "1 Jan · monthly" −960,00 €.
4. **Recent transactions**: Card v2 flush, title "Recent transactions", action Segmented All / Expenses / Income (active All). Content: AiBanner v2 inline inside `padding 16px 20px 4px` (title "4 transactions have no category yet", body "Let the AI suggest one for each. You can change any of them afterwards.", action "Categorize 4"). Then 6 TxRow v2 `compact` rows:
   - REWE Markt Leopoldstr. · "REWE · N26 Main" · 🛒 Groceries [Merchant] · 14 Dec · −42,90 €
   - Netflix Standard · "Netflix · recurring" · 🎮 Entertainment (manual) · 13 Dec · −13,99 €
   - To Savings Space · "N26 Main → N26 Savings" · Badge transfer "Transfer" · 12 Dec · 600,00 € (transfer)
   - DB Fernverkehr München Berlin · "Deutsche Bahn · Erste" · 🚗 Transportation [AI 94%] · 10 Dec · −79,90 €
   - Apotheke am Markt · "Apotheke am Markt · N26 Main" · 🏥 Health [AI 61%, check] · 8 Dec · −18,45 €
   - Gehalt Dezember · "Employer · recurring" · 💼 Salary · 1 Dec · +3.950,00 € (IconTile income lead)

   Footer link: a 48px-tall full-width row "View all 48 transactions" + chevron-right (14px/500, hover `bg-muted`), linking to `/dashboard/transactions`.

- Removed from this page: the stacked DashboardHeader, the Upload / Recurring / Add Income / Add Expense buttons, and the floating bottom nav.

### Overview (Tracker) · mobile (changed), `zHJbNHS_uq`, 390×1400

Background `bg-background`, bottom padding 96px for the tab bar.

1. MobileHeader (tracker "Household", bell with a dot).
2. Content block `px-4 pt-1 flex-col gap-3`:
   - h1 "Overview", 30px/600, -0.02em tracking.
   - FilterBar `lg`, period "Dec 2026".
   - KpiCard hero "Balance" "+2.107,63 €" "Income minus spending in December".
   - A 2-column grid (gap 12px): KpiCard "Spent" −1.842,37 € (caption "12% less than Nov", value 20px, no icon or trend), KpiCard "Income" +3.950,00 € (caption "2 bookings", value 20px).
   - Transferred row: `flex gap-3 px-4 py-3 rounded-xl border bg-card`, IconTile transfer, then "Transferred" (14px/500) over "Own accounts, not counted" (12px muted), then Amount transfer "600,00 €" on the right.
   - AiBanner v2 stacked: "4 bookings without category" / "Let the AI suggest one for each." / "Categorize 4".
   - Row with h2 "Transactions" (20px/600) and a ghost `icon-lg` 44px search button (`aria-label="Search transactions"`), `pt-3`.
   - Segmented `lg`, full width: All / Expenses / Income.
3. Day-grouped list. Each day heading is an `h2`, `flex justify-between px-4 pt-5 pb-1.5`, 12px/600 uppercase tracking-wider muted, with the day total on the right ("Today, 14 Dec" −42,90 €; "Yesterday, 13 Dec" −13,99 €; "Friday, 12 Dec" with an empty total for a transfer-only day; "Wednesday, 10 Dec" −79,90 €). Under each heading, a `bg-card border-y` list with dividers between TxItems:
   - REWE Markt Leopoldstr. / "🛒 Groceries · N26 Main" / −42,90 €
   - Netflix Standard / "🎮 Entertainment · Recurring" / −13,99 €
   - To Savings Space / "N26 Main → N26 Savings" / 600,00 € transfer (IconTile transfer)
   - DB Fernverkehr München Berlin / "🚗 Transportation · Erste" / −79,90 €, meta "AI 94%"
4. MobileTabBar fixed at the bottom, active = overview.

### Add transaction · desktop, dark theme (changed), `qzB2KiJ3vO`, 1280×1110

This frame is drawn in **dark** mode, which shows that the theme must work. Light mode uses the same layout. AppSidebar active = transactions. Content `max-w-[640px] mx-auto flex-col gap-5`.

1. Back link: 40px tall, chevron-left + "Back to transactions", 14px muted.
2. PageHeader: "Add transaction", description "Saved to Household. Diana sees it right away." (tracker name and the other member's name).
3. Form card: `p-6 rounded-xl border bg-card flex-col gap-5`:
   - Segmented `lg` full width: **Expense** | Income. This is a ToggleGroup and replaces the separate add-expense and add-income pages.
   - Input v2 `amount`: label "Amount", value "42,90 €".
   - Input v2: label "Description", value "REWE Markt Leopoldstr.", hint "Shown in lists and used to find the merchant." (drawn in the focus state).
   - 2 columns, gap 16px: Input v2 "Date" with a calendar prefix, "14.12.2026" (a date picker); Select v2 "Account" "N26 Main".
   - Select v2 "Category" "🛒 Groceries". Below it (`gap-2`, 12px muted): an AI suggestion chip (`h-8 px-2.5 rounded-md border border-dashed border-ai text-ai bg-ai-soft text-sm font-medium`, sparkles icon, "Suggested from merchant REWE") followed by the text "Leave empty to let the AI decide after saving."
   - Recurring section (`border-t pt-5 flex-col gap-4`):
     - Switch row (min 44px): Switch (44×24, on = primary) + "Repeats" (14px/500) and "Creates a recurring series and books future dates automatically." (12px muted).
     - Shown when on: "Frequency" label + Segmented full width Daily | Weekly | **Monthly** | Yearly.
     - 2 columns: Input v2 "Starts" "14.12.2026"; Input v2 "Ends (optional)" with placeholder "No end date". This replaces the "Has end date" switch.
   - Actions (`border-t pt-5 flex justify-end gap-2`): ghost "Cancel", outline "Save and add another", default with a check icon "Save expense" (the label follows the type: "Save income").
4. Hint under the card, 12px muted, centered: "Tip: press `N` anywhere to add a transaction." (`<kbd>` in Geist Mono with a 1px border and 4px radius).

### NEU · Add transaction · mobile sheet (new), `zheLALBF9r`, 390×844

A bottom Sheet (`npx shadcn add sheet`, side bottom) opened by the MobileTabBar plus button, or by `N` on mobile. Backdrop `rgb(12 10 9 / .5)`. Panel `top: 44px`, `rounded-t-[20px] bg-background`, `role="dialog" aria-modal aria-label="Add transaction"`.

1. Grab handle: 40×5, radius 9px, `bg-input`, 8px from the top, centered.
2. Header row: h1 "New transaction" (18px/600) and a ghost `icon-lg` Close button (X).
3. Body `px-4 py-2 flex-col gap-4`:
   - Segmented `lg` full width: Expense | Income.
   - Input v2 `amount` "Amount" "42,90 €".
   - Input v2 `lg` "Description" (focused).
   - "Category" label + a horizontal chip radiogroup (`role="radiogroup"`). Chips are 40px tall, `px-3 rounded-full border border-input bg-card text-sm`, and the selected chip is `bg-primary text-primary-foreground border-primary`. Chips: 🛒 Groceries (selected), 🍕 Food, 🚗 Transport, "More…" (opens the full category list). Make the row scroll horizontally: the frame clips "More…" (see open questions).
   - 2 columns (gap 12px): Input v2 `lg` "Date" "Today"; Select v2 `lg` "Account" "N26 Main".
   - Switch row (min 44px, 16px text): "Repeats", shown off (track `bg-input`, white knob).
4. Sticky footer: `px-4 pt-3 pb-7 border-t bg-card`, full-width Button v2 `lg` "Save expense".

### NEU · Transactions · desktop (new), `NLXbNSYNHb`, 1280×1000

Route `/dashboard/transactions`. AppSidebar active = transactions. `main` gap 20px.

1. PageHeader: "Transactions", description "48 bookings · −1.842,37 € spent, +3.950,00 € income". Actions: outline "Re-categorize with AI" (sparkles), outline "Import CSV" (upload, links to `/dashboard/upload-statement`).
2. Search: full-width Input v2 with a search prefix, placeholder "Search description, merchant or amount" and label "Search" (the label is visually hidden in the frame, so keep it `sr-only`).
3. Filter row (`flex gap-2 items-end flex-wrap`): FilterBar (period, account); Select v2 with the label hidden, 200px, "All categories"; Select v2 "Sort by" with the label hidden, 170px, "Newest first"; spacer; Segmented All | Expenses | Income | Transfers.
4. **Multi-select toolbar** (new, shown when at least 1 row is selected): `role="toolbar" aria-label="2 selected"`, `rounded-lg bg-primary text-primary-foreground text-sm py-1.5 pr-1.5 pl-4 flex items-center gap-2`. Content: "**2 selected**" (600), then "· −56,89 €" at 75% opacity (the sum of the selected rows), spacer, then action buttons, each 36px `px-3 rounded-md` on primary-foreground at 14%: "Set category", "Assign to trip", "Make recurring", "Delete". Then a 36×36 X button "Clear selection".
5. Table card: `rounded-xl border bg-card overflow-hidden`.
   - Month header: `flex justify-between px-5 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground bg-muted border-b`, "December 2026" on the left and "Out −1.842,37 € · In +3.950,00 €" on the right.
   - TxRow v2 rows (full, with checkbox and account): REWE (selected) · N26 Main · 14 Dec · −42,90 €; Netflix Standard "Netflix · series Netflix, monthly" (selected) · 13 Dec · −13,99 €; To Savings Space (transfer badge) · 12 Dec · 600,00 €; DB Fernverkehr "Deutsche Bahn · trip Berlin Weekend" · Erste · AI 94% · −79,90 €; Apotheke am Markt · AI 61%, check · 8 Dec · −18,45 €; Kartenzahlung 4711 "No merchant found" (IconTile neutral with a credit-card icon) · CategoryChip none "Add category" · Erste · 6 Dec · −9,50 €; Gehalt Dezember "Employer · series Salary, monthly" · 💼 Salary · 1 Dec · +3.950,00 €.
   - Pagination footer: `px-4 py-2.5 text-sm text-muted-foreground`, "Showing 1 to 7 of 48" on the left, outline sm "Previous" (disabled) and "Next" on the right.
6. **Row menu** (DropdownMenu from the ⋯ button), 236px, `p-1 rounded-lg border bg-popover shadow-[0_12px_32px_rgb(0_0_0/.14)]`, items 36px `px-2.5 rounded-sm gap-2.5` with 16px muted icons, highlighted item `bg-muted`: Edit (pencil), Show transfer details (arrow-left-right, transfers only), Convert to recurring (repeat), Change type (arrow-up-right), Assign to trip (plane), separator, Delete (trash, `text-expense`). `aria-label="Actions for <description>"`.

- Mobile (not drawn): use the Overview mobile list pattern (search button, Segmented, day groups, TxItem). Multi-select on mobile: see open questions.
- The Clear All Data button moves from this list to Settings · Admin and data.

### NEU · Edit transaction · series scope (new), `sQH23xtYDG`, 1280×860

A dialog over the Transactions page. Backdrop `rgb(12 10 9 / .5)`. Dialog 560px wide, `rounded-2xl bg-card shadow-[0_24px_64px_rgb(0_0_0/.25)]`, `aria-labelledby`.

1. Header `px-6 pt-6 pb-2 flex gap-3`: MerchantIcon "NE", h2 "Edit Netflix Standard" (18px/600) with the subtitle "Part of the series Netflix, monthly since March 2024" (14px muted), and a ghost icon Close button.
2. Body `px-6 py-4 flex-col gap-4`:
   - 2 columns: Input v2 "Amount" "15,99 €" with hint "Was 13,99 €" (shown when the value changed); Input v2 "Date" "13.12.2026".
   - Select v2 "Category" "🎮 Entertainment".
   - Fieldset, legend "Apply changes to" (14px/500): three radio cards (RadioGroup, `gap-2`). Each card is `flex gap-3 px-4 py-3.5 rounded-lg border border-input bg-card` with a 20px radio, a bold 14px/600 title and a 14px muted body. The selected card has a 2px `border-primary`, `bg-muted`, and a filled radio (6px primary border):
     - "Only this booking", "13 Dec stays an exception, the series is unchanged." → `mode=single`
     - "This and all future bookings" (selected), "From 13 Dec on. 9 past bookings keep 13,99 €." → `mode=future`
     - "All bookings in the series", "Changes all 10 bookings, including past ones." → `mode=all`
3. Footer `px-6 py-4 border-t bg-background flex justify-between`: ghost "Delete…" (trash) on the left, which opens DeleteRecurringDialog; outline "Cancel" and default "Save changes" on the right.

- Show the scope fieldset only for transactions with a `recurringId`.

### NEU · CSV import · step 3 review (new), `YYc9jXF-7v`, 1280×940

Route `/dashboard/upload-statement`. AppSidebar active = import.

1. PageHeader: "Import bank statement", "CSV from N26, Erste or any bank, up to 5 MB. Duplicates are detected for you."
2. Stepper `<ol aria-label="Import steps">`, 3 equal items with gap 8px. Each item is `px-3.5 py-3 rounded-lg border bg-card text-sm` with a 26px round number, a bold title and a 12px muted subline:
   - done items: the number circle is `bg-income-soft text-income` with "✓". "Upload file" / "n26-nov-dec.csv · 31 rows"; "Map columns" / "Date, Payee, Amount detected".
   - current item (`aria-current="step"`): 2px `border-primary`, circle `bg-primary text-primary-foreground` "3". "Review and import" / "Into account N26 Main".
3. Results card (`rounded-xl border bg-card`):
   - Tab bar `p-2 bg-muted border-b gap-1.5`. Tabs are 36px `px-3 rounded-md` 14px/500 muted, and the active tab is `bg-card text-foreground` with a 1px border ring. Tabs: "All 31", "New" + Badge income "23", "Matches existing" + Badge neutral "4", "Series matches" + Badge ai "3", "Duplicates, skipped" + Badge outline "1".
   - Table (14px): header row 12px/600 muted `bg-muted` with columns [checkbox 44px] Date | Description | Category | Result | Amount (right). Cells `px-3 py-2.5 border-b`.
   - Rows: 28 Nov EDEKA Center "Card payment" · CategoryChip merchant 🛒 Groceries · Badge income (plus icon) "New" · −63,18 €; 27 Nov Spotify AB "Direct debit" · 🎵 Subscriptions · Badge ai (repeat icon) "Series Spotify, 98%" · −17,99 €; 25 Nov Lidl sagt Danke · 🛒 Groceries AI 91% · Badge neutral (check icon) "Updates booking of 25 Nov" · −24,07 €; 24 Nov Uber BV · 🚗 Transportation "AI 58%, check" · New · −14,30 €; **skipped row** (all text muted, checkbox unchecked): 22 Nov REWE Markt Leopoldstr. "Already imported by bank sync" · "–" · Badge outline "Duplicate, skipped" · −31,40 €; 20 Nov Max Mustermann "Transfer in" · CategoryChip none "Add category" · New · **+120,00 €** in `text-income`.
   - Amount cells are right-aligned, `tabular-nums`, 600. Use the Checkbox primitive (18px, radius 5px, checked = primary).
4. Footer bar (`px-4 py-3.5 rounded-xl border bg-card flex gap-2 items-center`): "**30 of 31 rows selected.** 23 new, 4 update existing bookings, 3 join a series." (the second sentence muted), then ghost "Back" and default "Import 30 rows".

- Steps 1 (upload) and 2 (column mapping) are not drawn. They follow the same stepper with the matching step current.

### NEU · Recurring (new), `qYokh-fOQ0`, 1280×920

Route `/dashboard/recurring`. AppSidebar active = recurring.

1. PageHeader: "Recurring", "Subscriptions, rent and salary. Future bookings are created automatically." Action: default "New series" (plus).
2. KPI row, 3 columns, gap 16px, no icons: "Fixed costs per month" −1.284,46 € "12 active expense series"; "Recurring income per month" +4.205,00 € "Salary and child benefit"; "Next 14 days" −991,98 € "3 bookings due".
3. Toolbar: Input v2 "Search series" with a search prefix, placeholder "Search by name, e.g. Netflix" (flex-1), and Segmented Active | Ended | All (aligned with `pt-[26px]` to the input control).
4. List card (`rounded-xl border bg-card`):
   - Group header (same style as the month header): "Expenses · 12" / "−1.284,46 € / month".
   - Series row grid: `minmax(0,2fr) 140px 120px minmax(0,1.3fr) 110px 40px`, gap 16px, `min-h-16 pl-5 pr-4 border-b text-sm`. Columns: who (lead + name 500 + "🏠 Rent · N26 Main" 12px muted) | frequency "Monthly, 1st" | "Next 1 Jan" (14px muted) | status badge | Amount (right) | ghost icon button ⋯ `aria-label="Actions for Rent"`.
   - Rows: Rent Leopoldstraße (IconTile house) · Monthly, 1st · Next 1 Jan · Badge outline "Since Jan 2023, no end" · −960,00 €. **Expanded** row Netflix (`bg-brand-soft`) · Monthly, 13th · Next 13 Jan · Badge outline "10 linked bookings" · −15,99 € · chevron-up "Collapse Netflix". Spotify Family · Monthly, 16th · Next 16 Dec · Badge warning "Ends 16 Mar 2027" · −17,99 €.
   - Expanded panel (linked bookings): `pl-[68px] pr-5 pb-3 pt-1`, background muted at 50%, `border-b`, 14px text. Lines (`flex justify-between py-1.5`, dashed top border between lines): "13 Dec 2026 · price change from here" **−15,99 €**; "13 Nov 2026" −13,99 €; "13 Oct 2026" −13,99 €. Then links (500): "Show all 10", "Edit series", "End or delete series" (`text-expense`).
   - Group header "Income · 2" / "+4.205,00 € / month". Row Salary (IconTile income) "💼 Salary · N26 Main" · Monthly, 1st · Next 1 Jan · "Since Apr 2022, no end" · +3.950,00 €.

### NEU · Statistics (new), `VPYIEIyBCd`, 1280×1020

Route `/dashboard/statistics`. AppSidebar active = statistics.

1. PageHeader: "Statistics", "Fixed costs come from series, flexible costs are one-time bookings." Actions: FilterBar (period "Jul to Dec 2026", "All accounts").
2. KPI row, 4 columns: "Fixed expenses" −7.706,76 € "Recurring, 6 months" (IconTile neutral repeat); "Flexible expenses" −5.912,40 € "One-time, 6 months" (IconTile brand arrow-down-right); "Fixed income" +25.230,00 € "Recurring, 6 months" (IconTile income repeat); "Flexible income" +640,00 € "One-time, 6 months" (IconTile income arrow-up-right).
3. Card v2 "Expenses over time", description "Stacked by fixed and flexible. Select a bar to see its bookings.", action Segmented Days | **Months**. Content: legend (12px muted, 10px swatches with radius 3px): Fixed = chart-3, Flexible = chart-1. Stacked column chart (Recharts), 220px tall, 14px gap between columns, grid lines every 55px in `--border`, bars with a 4px top radius, fixed segment at the bottom. X labels 12px muted: Jul, Aug, Sep, Oct, Nov, "Dec (so far)". The selected bar has a 2px ring outline with a 2px offset. Chart `role="img"` with a descriptive `aria-label`.
4. 2 columns (`1.4fr 1fr`):
   - Card v2 "By category", "Share of all expenses". Rows grid `140px 1fr 80px 44px` gap 12px: label, a 10px track `bg-muted` with a chart-1 fill, amount (600 tabular), percent (12px muted). 🏠 Rent 5.760 € 42%; 🛒 Groceries 3.214 € 24%; 🚗 Transportation 1.380 € 10%; 🍕 Food & Dining 1.104 € 8%.
   - Card v2 "AI accuracy", "How often you kept the AI's category". "91%" (24px/600) + Badge income "+6 pts since July", then a 90px-tall line chart, stroke `--ai` 2.5px, with an end dot r=4.

### NEU · Trips (new), `pZSF-v4YX-`, 1280×560

Route `/dashboard/trips`. AppSidebar active = trips.

1. PageHeader: "Trips", "Group bookings by trip to see what a holiday really cost." Action: default "New trip" (plus).
2. Segmented filter (self-start): "All 4" | "Upcoming 1" | "Past 3" (new filter).
3. Grid of 4 columns, gap 16px. Trip card: `rounded-xl border bg-card overflow-hidden`, a 130px cover image (`bg-cover`), body `p-4 flex-col gap-1.5`: h3 16px/600, "12 to 15 Dec 2026 · 4 days" (14px muted), and a footer row (`mt-2 pt-3 border-t flex justify-between`) with "14 bookings" (muted) and the Amount.
   - Berlin Weekend: Badge brand "**Happening now**" over the cover at top-left 12px (new). 12 to 15 Dec 2026 · 4 days · 14 bookings · −486,20 €.
   - Santorini: 2 to 16 Aug 2026 · 15 days · 61 bookings · −3.412,75 €.
   - Ski trip Zillertal: 14 to 21 Feb 2026 · 8 days · 27 bookings · −1.958,10 €.
   - "New trip" card: `p-6 rounded-xl border-[1.5px] border-dashed border-input text-center`, IconTile brand lg (plus), then "Plan a new trip" (foreground, bold) and "Bookings in its dates can be assigned in one go" (14px muted).

### NEU · Trip detail (new), `2G48UbOtJ7`, 1280×700

Route `/dashboard/trips/[id]`. AppSidebar active = trips. `main` has no padding at the top.

1. Hero: 200px tall, a cover image with a gradient overlay `linear-gradient(to top, rgb(12 10 9/.75), rgb(12 10 9/.1) 70%)`, `px-10 py-6`, white text. Top: a 36px back pill "← All trips" (`bg-white/16 rounded-md text-sm font-medium`). Bottom row: h1 "Berlin Weekend" (30px/600) with "12 to 15 Dec 2026 · Christmas markets and the Philharmonie" (14px, 90% opacity), and on the right a white 40px button "Edit trip" (text #1c1917, 14px/500).
2. Body `px-10 py-6 flex-col gap-5`:
   - KPI row, 3 columns: "Spent on this trip" −486,20 € "14 bookings, 121,55 € per day"; "Income" +79,90 € "Diana paid back her ticket"; "Net cost" −406,30 € "Spent minus income".
   - 2 columns (`1fr 1.3fr`):
     - Card v2 "Spending by day". Rows grid `70px 1fr 90px`: Fri 12 171,40 € (72%), Sat 13 198,30 € (100%), Sun 14 74,60 € (38%), Mon 15 41,90 € (21%), with a 10px chart-1 track. Footnote (12px muted): "By category: 🚗 Transportation 46%, 🍕 Food & Dining 31%, 🎭 Culture 23%".
     - Card v2 flush "Linked bookings", "Expenses 12 · Income 2", action outline sm "Add bookings" (plus). TxItems: DB Fernverkehr München Berlin "Fri 12 Dec · 🚗 Transportation" −79,90 €; Berliner Philharmoniker "Sat 13 Dec · 🎭 Culture" −112,00 €; "Diana, Bahnticket" "Sun 14 Dec · Income" +79,90 € (IconTile income).

### NEU · Settings · Members (new), `zc3J-oWy1q`, 1280×800

Route `/dashboard/settings` (Members section). AppSidebar active = settings. Shared settings layout: PageHeader "Settings", "Household · you are the owner", then a grid `220px 1fr` with gap 32px: SettingsNav on the left, a stack of cards with gap 16px on the right.

- Card v2 "Invite someone", "They get an email and can accept from the bell in the sidebar." Content row (`flex gap-2 items-end`): Input v2 "Email address" with placeholder "name@example.com" (flex-1), Select v2 "Role" "Member" (160px), and default "Send invite".
- Card v2 flush "Members", "2 people can see and edit this tracker". Member rows: `min-h-16 px-5 gap-3 border-t text-sm`, a 36px round avatar, name (500) over a 12px muted line, then badges and actions:
  - "M" avatar `bg-brand-soft text-brand-ink`, "Max (you)", "max@example.com", Badge brand "Owner".
  - "D" avatar `bg-muted`, "Diana", "diana@example.com · joined Mar 2025", Badge neutral "Member", ghost sm "Remove".
  - Pending: avatar with a dashed `border-input` and "?", "lena@example.com", "Invited 2 days ago, not accepted yet", Badge warning "Pending", ghost sm "**Resend**" (new), ghost sm "Revoke".

### NEU · Settings · Bank sync (new), `x7nY4DhIZQ`, 1280×860

AppSidebar active = **bank** (not settings). SettingsNav active = bank.

- Info strip: `px-4 py-3.5 rounded-xl bg-muted text-sm flex gap-3`, IconTile brand (landmark), "Booked transactions sync about every 6 hours through Enable Banking (PSD2). Banks allow about 4 automatic fetches a day.", and default "Connect a bank" (plus).
- Card v2 flush "N26", "Consent valid until 14 Mar 2027 · last sync today 09:12". Actions: Badge income (check) "Connected", outline sm "Sync now", ghost icon ⋯ "More for N26". Account rows grid `minmax(0,1.4fr) minmax(0,1fr) 150px 110px`, gap 12px, `px-5 py-3.5 border-t items-end`:
  - "Main account" + a "Rename" link (12px muted), IBAN in Geist Mono 12px muted "DE89 1001 1001 2620 4410 74" + " · balance 2.814,30 €"; Select v2 "Book into" "N26 Main"; Input v2 "Import from" "01.09.2026"; Badge income "412 synced".
  - "Savings Space", "Space · DE89 …4410 75"; Book into "N26 Savings"; 01.09.2026; "18 synced".
  - "Shared Space", "Space · DE89 …4410 76"; Book into "Don’t import"; no date; Badge outline "Skipped".
- Card v2 flush "Erste Bank", "Consent expires in 9 days, renew to keep syncing". Actions: Badge warning (alert icon) "Renew soon", default sm "Renew consent". Row: "Giro" "AT61 2011 1000 0000 1234"; "Erste"; "15.10.2026"; "96 synced".

### NEU · Settings · AI and Claude (new), `9AYEjNeAg6`, 1280×900

AppSidebar active = settings, SettingsNav active = ai.

- Card v2 "AI categorization", "New bookings without a category get one from the model below." Action: a Switch (on) with `aria-label="Enable AI categorization"`. Content: 2 columns with Select v2 "Model" "claude-sonnet-5-5 via LiteLLM" and Input v2 "API key" "••••••••••••••••3f9a" with hint "Stored server-side, never sent to the browser". Below them, a stats strip (`mt-4 px-3.5 py-3 rounded-lg bg-ai-soft text-sm flex gap-3`): an 18px chart icon in `--ai`, "**91% kept** over the last 30 days, 214 bookings categorized. 19 changed by you, the model learns from those.", and outline sm "Re-categorize all".
- Card v2 flush "Connect Claude (MCP)", "Let Claude read and add bookings in Household. Each token acts as you and can be revoked any time." Action: default "New token" (plus). Content:
  - A new-token callout, shown once after creation: `mx-5 mb-4 p-3.5 rounded-lg border-2 border-income bg-income-soft text-sm flex-col gap-2`. "**Token created. Copy it now, it is shown only once.**", then a row with the token in a `code` box (`px-3 py-2.5 rounded-md bg-card border`, Geist Mono 12px) "ct_9fK2mQx7Lr4vT1bN8pZc3W" and outline "Copy". Below that (12px muted): "claude.ai: add a custom connector with https://tracker.example/api/mcp/ct_… · Claude Code: claude mcp add --transport http carrot-tracker …".
  - Token rows: `min-h-[60px] px-5 gap-3 border-t`, IconTile ai (plug icon), name (500) + 12px muted, ghost sm "Revoke": "Claude Desktop" "Created 3 Dec · last used today 08:40"; "Claude Code laptop" "Created 18 Nov · never used".

### NEU · Settings · Admin and data (new), `nuWWAlx2G5`, 1280×760

AppSidebar active = settings, SettingsNav active = admin.

- Card v2 "Merchant backfill", "Match merchants and logos for older bookings that were imported before merchant detection." Content row: an 8px Progress (`bg-muted` track, `bg-primary` fill at 64%), "412 of 640" (14px tabular), outline "Run backfill".
- **Danger zone** section (`aria-labelledby`): `rounded-xl bg-card overflow-hidden`, with a 1.5px border in expense at 45% (`border-[color-mix(in_oklch,var(--expense)_45%,transparent)]`). Header `px-5 py-4`: h2 "Danger zone" (16px/600 `text-expense`) and "These actions cannot be undone. You will be asked to type the tracker name." (14px muted). Rows `px-5 py-4 border-t flex gap-4 items-center`:
  - "Delete all transactions" / "Removes 1.284 bookings in Household. Series, accounts and categories stay." → destructive "Delete transactions…". This opens a confirm dialog that requires typing the tracker name, then calls the existing `POST /api/admin/clear-data`.
  - "Leave tracker" / "Only possible after another member became owner." → outline disabled "Leave Household". See open question 8.

### NEU · Sign in (new), `oHGzco9MuG`, 1280×800

Route `/` (`AuthForm.tsx`). No sidebar. Grid of 2 equal columns, full height, `bg-background`.

- Left column `px-14 py-10 flex-col justify-between`:
  - Top: logo row (24px carrot + "Carrot Tracker", 600).
  - Middle: a form, max width 380px, centered, `gap-4`, `aria-labelledby`. h1 "Welcome back" (30px/600), "Sign in to see your trackers." (14px muted). Segmented full width "Sign in" | "Create account" (replaces Login/Sign Up). Input v2 `lg` "Email" "max@example.com". Input v2 `lg` "Password", drawn in the **invalid** state with the error hint "Email or password is wrong. Try again or reset your password." Full-width Button v2 `lg` "Sign in". "New here? A verification link is sent after sign up." (14px muted, centered).
  - Bottom: 12px muted "Privacy · Terms · Self-hosted, your data stays on your server" (links to `/privacy` and `/terms`).
- Right column: `m-3 rounded-2xl bg-primary text-primary-foreground p-14 flex-col justify-end gap-4 relative overflow-hidden`. A decorative 320px `bg-brand` circle at 90% opacity, top-right at -60px/-60px. Quote "Every euro in one place, shared with the people you live with." (30px/600, -0.02em tracking, line-height 1.2, max 440px). Sub "Bank sync, CSV import, recurring payments, trips and AI categories. Built for two." (14px, 80% opacity, max 420px).
- Mobile (not drawn): hide the right column and give the form full width.

---

## New features

All of these were approved by the user on 2026-12-15 and do not exist in the code yet.

1. **Overview card "Where the money went"**: top 4 expense categories in the current FilterBar period and account, plus an "N more" row that sums the rest. Data: `GET /api/statistics/by-category` (existing). Bar widths are shown relative to the period's spend (the mock values are illustrative; use amount ÷ largest category amount, or a share of the total, consistently). The four bars use chart-1 to chart-4, and the "more" bar uses `--input`. Empty state: hide the card or show "No spending in this period". Action "Open statistics" keeps the period query string.
2. **Overview card "Coming up"**: active recurring series whose next due date is within 14 days of today, sorted ascending, at most 3 to 5 rows. Each row shows a MerchantIcon or IconTile, the series name, "Tomorrow · monthly" / "18 Dec · monthly" (relative or short date, then the frequency in lowercase), and the signed amount. Data: `GET /api/recurring` (existing), with the next date computed client- or server-side. Action "All series" goes to `/dashboard/recurring`. Empty state: "Nothing due in the next 14 days".
3. **Multi-select in the transaction list** (desktop): a checkbox column (and Shift-click range selection, optional). Selecting shows the toolbar with the count, the sum of the selected rows (signed), "Set category", "Assign to trip", "Make recurring", "Delete" and "Clear selection". Selected rows are `bg-brand-soft`. Each bulk action reuses existing single-item endpoints in a loop or a new bulk endpoint, with a confirm dialog for Delete. After a bulk change, show an undo Alert or toast. The header checkbox selects all visible rows.
4. **Resend invitation**: a "Resend" ghost button on pending invitations in Settings · Members. Needs a new owner-only route, for example `POST /api/invitations/[id]/resend`, that re-sends the email for the existing pending invitation (and refreshes its expiry), reusing the per-tracker rate limit from `src/pages/api/trackers/[id]/invite.ts`. "Revoke" uses the existing `DELETE /api/invitations/[id]`.
5. **Keyboard shortcut N**: a global `keydown` listener (for example `src/hooks/useHotkey.ts`, mounted in AppSidebar) for `n`/`N` with no Ctrl, Meta or Alt modifier, ignored when focus is in an `input`, `textarea`, `select` or `[contenteditable]`, or when a dialog is open. On desktop it navigates to the add page; below `lg` it opens the Add transaction sheet. It is advertised in the tip text on the Add page. Optionally add `aria-keyshortcuts="N"` to the Add buttons.
6. **Trips filter and badge** (listed in the brief alongside the approved features): Segmented "All n" / "Upcoming n" / "Past n" based on the trip dates relative to today, plus a Badge brand "Happening now" on the cover when today falls between the start and end dates.

The designs also show these smaller additions. Each is new UI on existing data:

- KPI trend "12% less" / caption "vs. 2.104,10 € in November" (needs the previous period's total).
- Transactions search field and sort select. Check whether `TransactionFilters.tsx` already covers them.
- Recurring KPIs (fixed costs per month, recurring income per month, next 14 days), the Active/Ended/All filter and inline expansion of linked bookings.
- Statistics fixed/flexible split KPIs and the stacked chart.
- Trip detail spend by day and the category split footnote.
- AI settings "% kept" stats strip (data exists through `/api/tracker-settings/[id]/ai-stats`).
- Bank sync per-account "Import from" date and synced counts.
- "Save and add another" on the Add page.

---

## Removed

- `FloatingBottomNav.tsx` and the NavTab pill nav (desktop and mobile). Replaced by AppSidebar and MobileTabBar. Remove the `transition:persist="bottom-nav"` view-transition CSS in `global.css` that only exists for it.
- `DashboardHeader.astro` (title block, email, bell, Sign out, stacked TrackerSwitcher / AccountSwitcher / DateRangePicker, action buttons). Replaced by AppSidebar, MobileHeader, PageHeader and FilterBar.
- The separate header buttons "Upload", "Recurring", "Add Income" and "Add Expense". There is now one "Add transaction" with an Expense/Income switch, and the sidebar items "Import CSV" and "Recurring".
- Separate add-income and add-expense page designs. Merged into one form (see open question 1 for routes).
- The "Has end date" switch. Replaced by an optional "Ends (optional)" date.
- Amber AI suggestion banner. Replaced by the purple AiBanner v2.
- The 10px `CategorySource` markers M / AI / MCH and the separate `AiConfidence` element. Replaced by CategoryChip's source text.
- Coloured (red) expense amounts in lists. Expenses are ink unless `tint`.
- Mobile bordered TransactionCard. Replaced by the TxItem list grouped by day.
- Card shadows (Card v2 uses a border only).
- The "Clear All Data" button in `TransactionList.tsx`. Moved to Settings · Admin and data · Danger zone.
- The 5-tab Settings strip (General, Members, Integrations, AI, Admin). Replaced by the vertical SettingsNav with 7 sections ("Integrations" is split into Bank sync and Connect Claude (MCP); Accounts is new).
- Auth Login / Sign Up tabs. Replaced by the Segmented control on the Sign in page.
- Inter font (`@fontsource/inter`).
- Blue primary colour. Blue now only means transfer.

---

## Open questions / unclear

1. **Add page route**: the design merges add-expense and add-income into "Add transaction" with an Expense/Income switch. Keep both routes with a preselected segment (`/dashboard/add-expense`, `/dashboard/add-income`), or add a single `/dashboard/add?type=` route and redirect the old ones? (Suggestion: single route plus redirects.)
2. **"Bookings" vs "Transactions"**: MobileTabBar labels the list tab "Bookings", while the sidebar, page titles and the rest of the copy say "Transactions" (and "bookings" appears in captions). Pick one label for nav.
3. **Overview route name**: the sidebar says "Overview", but the route is `/dashboard/tracker`. Keep the route or rename it to `/dashboard` (which currently redirects)?
4. **FilterBar placement**: PageHeader's spec says filters go in a row below the header, but the Overview and Statistics frames put the FilterBar in the header actions, while Transactions puts it below. Treat header placement as fine when the page has no other actions?
5. **Settings sections**: SettingsNav has separate "AI categorization" and "Connect Claude (MCP)" items, but frame `9AYEjNeAg6` shows both cards under the "AI categorization" item. One page or two? On desktop: tabs or real routes `/dashboard/settings/<section>`? Also, for Bank sync the AppSidebar highlights "Bank sync" (Data group) rather than "Settings", so the route for bank sync needs a decision.
6. **Dark destructive button**: Button v2 destructive uses `--expense--next` with white text. In dark mode that is #ff8785 behind white text (about 2.3:1, which fails AA). Use dark text (`--primary-foreground`) on destructive in dark mode, or a darker red fill?
7. **Invite "Role" select**: the design adds a Role select ("Member") to the invite form, but `createInvitationBody` only takes an email and invitations have no role. Drop the select, or add role support (owner/member already exist on memberships)?
8. **"Leave tracker"**: shown disabled in the Danger zone. There is no leave-tracker endpoint and no ownership-transfer flow. Out of scope (show it disabled with its explanation), or build it?
9. **AI confidence levels**: the old UI had high (≥ 80%), medium (≥ 50%) and low. CategoryChip has only `ai` (purple) and `ai-low` ("check", amber). Confirm the threshold is 80%.
10. **Mobile versions** of Transactions, Recurring, Statistics, Trips, Trip detail, Settings, Import and Sign in are not drawn. The brief says they "follow the pattern". Also not drawn: Settings General and Accounts, CSV steps 1 and 2, `/auth/verify`, `/invitations/result`. Multi-select on mobile (long-press?) is not specified.
11. **Light mode of the Add page and dark mode of every other screen** are not drawn. Only `qzB2KiJ3vO` is dark. The tokens cover both themes.
12. **Design problems found by inspection** (candidates to fix in code, not specs):
    - `zheLALBF9r` (mobile add sheet): the category chip row clips "More…" at 390px. Make the row horizontally scrollable, or wrap it.
    - `pZSF-v4YX-` (Trips): the frame is only 560px tall, so the sidebar footer (Invitations, user) overflows by 124px. This is a frame artifact; in the app the sidebar is full viewport height.
    - `NLXbNSYNHb` (Transactions): the open row menu overlaps rows. This is intended (a dropdown is shown open).
13. **Approval**: all branch frames are still `Draft` in Doop. The user approved the direction in chat, but nobody has moved the frames to "Approved". Confirm before implementing, or ask the user to set the statuses.
14. **Signed amounts formatting**: the design uses the true minus sign (U+2212) "−42,90 €". `formatCurrency` (de-DE Intl) outputs a hyphen-minus. Decide whether to swap it (affects tests and copy/paste).
15. **Safe-area gradient overlays** (`#safe-area-top/bottom` in `global.css`): the design does not mention them. With a docked MobileTabBar that pads `env(safe-area-inset-bottom)`, the bottom overlay is probably redundant.
