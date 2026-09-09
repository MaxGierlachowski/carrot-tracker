# Date Range Filter Consolidation Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Consolidate two out-of-sync date range pickers into a single picker below the action buttons, making it the source of truth for summary cards and transaction history.

**Architecture:** Move `DateRangePicker` from the Astro layout header to below the action buttons; remove the second picker from `TransactionFilters`; sync `TransactionList` internal filter state with external `startDate`/`endDate` props.

**Tech Stack:** Astro, React, TypeScript, Tailwind CSS, shadcn/ui

---

## Task 1: Make `onDateRangeChange` optional in DateRangePicker

**Files:**
- Modify: `src/components/react/DateRangePicker.tsx:18-22`

- [ ] **Step 1: Update the interface**

```tsx
interface DateRangePickerProps {
  dateRange: DateRange | undefined
  onDateRangeChange?: (range: DateRange | undefined) => void
  className?: string
}
```

- [ ] **Step 2: Guard the callback calls**

Find the three places where `onDateRangeChange` is called and add optional chaining:

```tsx
// In handlePresetClick:
onDateRangeChange?.(value)

// In handleClear:
onDateRangeChange?.(undefined)

// In Calendar onSelect:
onDateRangeChange?.(range)
```

- [ ] **Step 3: Verify no TypeScript errors**

Run: `cd /paperclip/workspace/carrot-tracker && npx tsc --noEmit --skipLibCheck 2>&1 | head -50`
Expected: No errors related to DateRangePicker

---

## Task 2: Move DateRangePicker below action buttons in DashboardLayout

**Files:**
- Modify: `src/layouts/DashboardLayout.astro:95-144`

- [ ] **Step 1: Remove DateRangePicker from the filter row**

Replace:
```astro
<!-- Filter row: AccountSwitcher and DateRangePicker -->
<div class="flex flex-col sm:flex-row gap-3 mb-4" transition:persist="dashboard-filters">
  <AccountSwitcher
    client:load
    currentAccountId={accountId}
  />
  <DateRangePicker
    client:load
    dateRange={parsedDateRange}
  />
</div>
```

With:
```astro
<!-- Filter row: AccountSwitcher -->
<div class="flex flex-col sm:flex-row gap-3 mb-4" transition:persist="dashboard-filters">
  <AccountSwitcher
    client:load
    currentAccountId={accountId}
  />
</div>
```

- [ ] **Step 2: Add DateRangePicker below the action buttons**

After the action buttons block (`{(activeTab === 'tracker' || activeTab === 'trips') && (...)}`), add:

```astro
<!-- Date Range Picker -->
<div class="mt-4 mb-4" transition:persist="dashboard-date-range">
  <DateRangePicker
    client:load
    dateRange={parsedDateRange}
  />
</div>
```

Make sure this is placed **after** the closing `)}` of the action buttons conditional but **before** the closing `</header>` tag.

- [ ] **Step 3: Verify layout renders correctly**

Run dev server or build: `npm run build`
Expected: Build succeeds without Astro template errors

---

## Task 3: Remove date range picker from TransactionFilters

**Files:**
- Modify: `src/components/react/TransactionFilters.tsx`

- [ ] **Step 1: Remove dateRange state and calendar imports**

Remove imports:
```tsx
import { format, startOfMonth, endOfMonth } from "date-fns";
```
Keep only what's still needed (the `cn` import may already be unused; leave it if other parts use it).

Remove imports:
```tsx
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
```

- [ ] **Step 2: Remove dateRange local state**

Remove:
```tsx
const [dateRange, setDateRange] = useState<DateRange | undefined>({
  from: startOfMonth(new Date()),
  to: endOfMonth(new Date()),
});
const [isCalendarOpen, setIsCalendarOpen] = useState(false);
```

- [ ] **Step 3: Update filter derivation**

Change:
```tsx
const filters = useMemo(
  () => ({
    search,
    categories: selectedCategories,
    sortBy,
    sortOrder,
    dateRange,
  }),
  [search, selectedCategories, sortBy, sortOrder, dateRange]
);
```

To accept `dateRange` as a prop. First, add to props:
```tsx
interface TransactionFiltersProps {
  onFiltersChange: (filters: FilterState) => void;
  className?: string;
  dateRange?: DateRange | undefined;
}
```

Then destructure it:
```tsx
export default function TransactionFilters({ onFiltersChange, className, dateRange }: TransactionFiltersProps) {
```

And update `useMemo`:
```tsx
const filters = useMemo(
  () => ({
    search,
    categories: selectedCategories,
    sortBy,
    sortOrder,
    dateRange,
  }),
  [search, selectedCategories, sortBy, sortOrder, dateRange]
);
```

- [ ] **Step 4: Remove date-range-related UI**

Remove the entire `Popover` block (lines ~176-218) that renders the date range picker button and calendar.

- [ ] **Step 5: Update helper logic**

Update `hasActiveFilters`:
```tsx
const hasActiveFilters =
  search || selectedCategories.length > 0 || sortValue !== "transaction_date:desc";
```

Update `activeFilterCount`:
```tsx
const activeFilterCount =
  (search ? 1 : 0) +
  selectedCategories.length +
  (sortValue !== "transaction_date:desc" ? 1 : 0);
```

Update `clearFilters`:
```tsx
const clearFilters = () => {
  setSearch("");
  setSelectedCategories([]);
  setSortValue("transaction_date:desc");
};
```

Remove `formatDateRange` helper function entirely.

- [ ] **Step 6: Verify no TypeScript errors**

Run: `npx tsc --noEmit --skipLibCheck 2>&1 | grep -i "TransactionFilters" || echo "Clean"`
Expected: "Clean"

---

## Task 4: Sync TransactionList with external date range props

**Files:**
- Modify: `src/components/react/TransactionList.tsx:95-104`
- Modify: `src/components/react/TransactionList.tsx:200-203`

- [ ] **Step 1: Change initial filters state to use props**

The existing code already does this, but verify it reads:
```tsx
const [filters, setFilters] = useState<FilterState>({
  search: "",
  categories: [],
  sortBy: "transaction_date",
  sortOrder: "desc",
  dateRange: startDate && endDate
    ? { from: new Date(startDate), to: new Date(endDate) }
    : undefined,
});
```

Leave as-is.

- [ ] **Step 2: Add useEffect to sync filters with prop changes**

Add after the initial state declaration (around line 104):

```tsx
// Sync external date range changes into local filters
useEffect(() => {
  setFilters((prev) => ({
    ...prev,
    dateRange: startDate && endDate
      ? { from: new Date(startDate), to: new Date(endDate) }
      : undefined,
  }));
}, [startDate, endDate]);
```

- [ ] **Step 3: Pass dateRange prop to TransactionFilters**

Find:
```tsx
<TransactionFilters onFiltersChange={setFilters} />
```

Replace with:
```tsx
<TransactionFilters
  onFiltersChange={setFilters}
  dateRange={filters.dateRange}
/>
```

- [ ] **Step 4: Verify TypeScript and build**

Run: `npx tsc --noEmit --skipLibCheck 2>&1 | head -30`
Expected: No errors

---

## Task 5: Smoke test the consolidated picker

- [ ] **Step 1: Start the dev server**

```bash
npm run dev
```

- [ ] **Step 2: Manual verification checklist**

Open `http://localhost:4321/dashboard/tracker` (or whatever port Astro uses):

1. **Default state:** Without URL params, verify:
   - SummaryCards shows "Selected period" (or whatever the API returns for all-time)
   - TransactionList shows "All your expenses and income in one place" or lists all transactions
   - The date range picker button says "Zeitraum wählen" (all time)

2. **Select a range:** Click the date picker, choose "Dieser Monat"
   - Verify URL updates to `?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD`
   - Verify SummaryCards updates
   - Verify TransactionList updates to the same month
   - Verify the "Showing X of Y transactions" count matches the range

3. **Category + search filters:** In TransactionList, use search and category filters
   - Verify they work independently of the date range
   - Verify clearing filters does not reset the date range

4. **Statistics tab:** Switch to Statistics
   - Verify charts load with the same date range

5. **Refresh:** Reload the page
   - Verify the selected range is preserved

- [ ] **Step 3: Run existing tests**

```bash
npm test 2>&1 | tail -30
```

Expected: All existing tests pass (or no test failures introduced by these changes)

---

## Commit Plan

1. `git add src/components/react/DateRangePicker.tsx`
   `git commit -m "refactor: make onDateRangeChange optional for Astro layout usage"`

2. `git add src/components/react/TransactionFilters.tsx`
   `git commit -m "refactor: remove embedded date range picker from transaction filters"`

3. `git add src/components/react/TransactionList.tsx`
   `git commit -m "fix: sync transaction list date range with external props"`

4. `git add src/layouts/DashboardLayout.astro`
   `git commit -m "feat: move date range picker below action buttons as single source of truth"`
