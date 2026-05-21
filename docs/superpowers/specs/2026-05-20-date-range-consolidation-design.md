# Date Range Filter Consolidation Design

## Problem

The main dashboard currently has **two independent date range pickers** that are out of sync:

1. **Header picker** — in `DashboardLayout.astro`, positioned next to `AccountSwitcher`
2. **Transaction list picker** — inside `TransactionFilters.tsx`, embedded within `TransactionList.tsx`

The header picker defaults to **all time** (`undefined`), while the transaction list picker defaults to **current month**. This causes the summary cards and transaction history to show different date ranges.

## Goal

Consolidate to a **single date range picker** that is the source of truth for:
- SummaryCards (top statistics)
- TransactionList (transaction history)
- StatisticsContent (charts on the statistics tab)

The picker should:
- Use the existing `DateRangePicker` component
- Be positioned **below the Upload / Add Income / Add Expense action buttons**
- Default to **all time**
- Continue updating the URL (`start_date` / `end_date`) so refresh preserves state

## Architecture

### Current Data Flow

```
DashboardLayout.astro
├── AccountSwitcher + DateRangePicker (header)
│   └── dispatches "filters-changed" custom event
│       └── TrackerContent listens → updates local state
│       └── StatisticsContent listens → updates local state
├── Action buttons
└── <slot /> page content
    └── TrackerContent
        ├── SummaryCards (receives startDate/endDate props)
        └── TransactionList
            └── TransactionFilters
                └── owns SECOND DateRangePicker (out of sync!)
```

### New Data Flow

```
DashboardLayout.astro
├── AccountSwitcher (header)
├── Action buttons
├── DateRangePicker (below action buttons)
│   └── dispatches "filters-changed" + updates URL
│       └── TrackerContent listens → updates local state
│       └── StatisticsContent listens → updates local state
└── <slot /> page content
    └── TrackerContent
        ├── SummaryCards (receives startDate/endDate props)
        └── TransactionList
            └── TransactionFilters
                └── NO date picker; uses props via sync effect
```

## Components

### 1. DashboardLayout.astro
- Remove `DateRangePicker` from the filter row next to `AccountSwitcher`
- Keep `AccountSwitcher` in the header
- Add `DateRangePicker` in a new row **below the action buttons**
- Continue passing `parsedDateRange` to it

### 2. DateRangePicker.tsx
- Make `onDateRangeChange` optional (it is already omitted in the Astro layout)
- Keep existing URL update and `filters-changed` event dispatch

### 3. TransactionFilters.tsx
- **Remove** the date range picker UI (Popover + Calendar + presets)
- **Remove** `dateRange` from local state
- **Remove** date-range-related logic from `hasActiveFilters`, `activeFilterCount`, and `clearFilters`
- Keep search, sort, and category filters intact
- Update `FilterState` interface: keep `dateRange` field so `TransactionList` can still pass it through, but it will be controlled externally

### 4. TransactionList.tsx
- Add `useEffect` to sync `filters.dateRange` with incoming `startDate` / `endDate` props
- Continue passing `filters` to `TransactionFilters`, but `dateRange` is now read-only from props
- The `fetchTransactions` callback already reads from `filters.dateRange`, so no API logic changes needed

## Default Behaviour

- `DateRangePicker` already defaults to `undefined` (all time) when no URL params are present
- `TrackerContent` already initializes `dateRange` to `undefined` when no URL params are present
- `TransactionList` currently initializes `filters.dateRange` to current month when props are missing; this will be overridden by the new sync `useEffect` so it aligns with the external picker

## Error Handling

- No new error paths introduced
- Existing fetch error handling in `SummaryCards`, `TransactionList`, and `StatisticsContent` remains unchanged

## Testing Plan

1. Load tracker page without URL params → verify both SummaryCards and TransactionList show all-time data
2. Select a date range → verify both sections update to the same range
3. Refresh page → verify URL params preserve the selected range
4. Switch to Statistics tab → verify charts use the same range
5. Verify search, sort, and category filters in TransactionList still work independently
6. Verify "Clear All Data" and CRUD operations still trigger refreshes correctly

## Files to Modify

- `src/layouts/DashboardLayout.astro`
- `src/components/react/DateRangePicker.tsx`
- `src/components/react/TransactionFilters.tsx`
- `src/components/react/TransactionList.tsx`
