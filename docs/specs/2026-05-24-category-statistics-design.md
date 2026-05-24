# Category-Based Spending Distribution - Design Spec

## Overview

Add a new bar chart to the Statistics page showing total spending broken down by expense category for a selected time frame. Each bar represents a category (e.g. "Food & Dining", "Transportation") with height indicating total spend amount.

## Current State Analysis

### Statistics Page (`/dashboard/statistics`)
- Rendered by `StatisticsContent.tsx` (467 lines) as a React island
- Two `LineChart` components: Static Costs (recurring) and Dynamic Costs (one-time)
- Both charts show expenses vs income over time, grouped by day or month
- Filters: date range (DateRangePicker), account (AccountDropdown), granularity (Days/Months)
- Four summary cards: Static Expenses, Static Income, Dynamic Expenses, Dynamic Income

### Statistics API (`GET /api/statistics`)
- Returns `{ static: { expenses, income }, dynamic: { expenses, income } }`
- Each is an array of `{ date, amount }` grouped by period
- Supports: `startDate`, `endDate`, `accountId`, `granularity` params
- Does NOT return category data

### Categories in the System
- **7 expense categories** (hardcoded DB CHECK constraint):
  - `food` → "Food & Dining"
  - `transport` → "Transportation"
  - `shopping` → "Shopping"
  - `bills` → "Bills & Utilities"
  - `entertainment` → "Entertainment"
  - `health` → "Health & Fitness"
  - `other` → "Other"
- Display mappings exist in 4+ React components (duplicated inline)

## Chosen Approach

**Approach 1: New API endpoint + new BarChart component** (Recommended)

Rationale: Clean separation of concerns. The existing statistics endpoint has a well-defined shape for time-series data. Adding category aggregation would either require a new response shape or complex conditional logic. A dedicated endpoint keeps both APIs simple and focused.

## API Design

### New Endpoint: `GET /api/statistics/by-category`

**Request:**
```
GET /api/statistics/by-category?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&accountId=123
```

All params optional (same pattern as existing `/api/summary` and `/api/statistics`).

**Response:**
```typescript
interface CategoryBreakdownItem {
  category: string;      // raw value: "food", "transport", etc.
  label: string;         // display label: "Food & Dining", "Transportation"
  amount: number;        // total spend in EUR for this category
  percentage: number;    // (amount / totalSpent) * 100, rounded to 1 decimal
}

interface CategoryBreakdownResponse {
  data: {
    items: CategoryBreakdownItem[];
    totalSpent: number;  // sum of all amounts
  };
}
```

Example response:
```json
{
  "data": {
    "items": [
      { "category": "food", "label": "Food & Dining", "amount": 450.50, "percentage": 35.2 },
      { "category": "bills", "label": "Bills & Utilities", "amount": 320.00, "percentage": 25.0 },
      { "category": "transport", "label": "Transportation", "amount": 180.75, "percentage": 14.1 },
      { "category": "shopping", "label": "Shopping", "amount": 150.00, "percentage": 11.7 },
      { "category": "entertainment", "label": "Entertainment", "amount": 95.00, "percentage": 7.4 },
      { "category": "health", "label": "Health & Fitness", "amount": 50.00, "percentage": 3.9 },
      { "category": "other", "label": "Other", "amount": 35.25, "percentage": 2.7 }
    ],
    "totalSpent": 1281.50
  }
}
```

**SQL (Supabase client):**
```typescript
let query = supabase
  .from("expenses")
  .select("category, amount");

if (hasDateFilter) {
  query = query.gte("expense_date", startDate).lte("expense_date", endDate);
}
if (hasAccountFilter) {
  query = query.eq("account_id", accountId);
}

const { data } = await query;
// Group by category in memory, compute totals and percentages
```

## Frontend: CategoryBarChart Component

### File: `src/components/react/CategoryBarChart.tsx`

**Props:**
```typescript
interface CategoryBarChartProps {
  startDate?: string;
  endDate?: string;
  accountId?: number | null;
}
```

**Component structure:**
- Fetches data from `GET /api/statistics/by-category`
- Renders a `Card` with:
  - `CardHeader` with title "Spending by Category"
  - `CardContent` with Recharts `BarChart`
- Reuses existing loading/error/empty state patterns

**Chart configuration:**
```tsx
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
```

- Single `Bar` component with multiple `Cell` children for per-bar coloring
- X-axis: category labels (horizontal, rotated if needed)
- Y-axis: EUR amount with `formatCurrency` formatter
- Tooltip: category name, amount (€), percentage
- Mirrors existing tooltip styling from `StatisticsContent.tsx`

**Color palette:**
```typescript
const CATEGORY_COLORS: Record<string, string> = {
  food: "#ef4444",       // red
  transport: "#f97316",  // orange
  shopping: "#eab308",   // yellow
  bills: "#3b82f6",      // blue
  entertainment: "#8b5cf6", // purple
  health: "#22c55e",     // green
  other: "#6b7280",      // gray
};
```

**Data ordering:**
- Sort by amount descending
- "Other" category always shown last regardless of amount

### Integration into StatisticsContent.tsx

- Add a new section below the "Dynamic Costs" chart
- Import and render `<CategoryBarChart ... />` passing the same filter props
- The component handles its own data fetching (like a self-contained card)
- Uses same `dateRange`, `currentAccountId`, `startDate`, `endDate`, `effectiveAccountId` values

## Files Modified/Created

| File | Action | Description |
|------|--------|-------------|
| `src/pages/api/statistics/by-category.ts` | **Create** | New API endpoint |
| `src/components/react/CategoryBarChart.tsx` | **Create** | New bar chart component |
| `src/components/react/StatisticsContent.tsx` | **Modify** | Add CategoryBarChart section |
| `docs/specs/2026-05-24-category-statistics-design.md` | **Create** | This spec |

## States

### Loading
- Centered `Loader2` spinner with "Loading category breakdown..." text
- Same pattern as existing StatisticsContent loading state

### Empty / No Data
- "No spending data for the selected period." message
- Same pattern as existing empty state

### Error
- Error message displayed in `text-destructive` color
- Console error logging (matching existing pattern)

### Edge Cases
- **All categories zero**: Show empty state message
- **Single category**: Single bar fills chart, works naturally
- **Very long category labels**: X-axis labels auto-handled by Recharts
- **No date range**: Queries all expenses (matches summary.ts pattern)
- **Account with no expenses**: Empty state

## Implementation Plan (6 tasks)

### Task 1: Create API endpoint `src/pages/api/statistics/by-category.ts`
- Import `APIRoute` from astro, `materializeExpenses` from lib/recurring
- Query expenses grouped by category with date/account filters
- Map categories to display labels (use same mapping object as other components)
- Compute percentage relative to total
- Return `CategoryBreakdownResponse`
- Error handling matching existing patterns

### Task 2: Create `src/components/react/CategoryBarChart.tsx`
- New React component with self-contained data fetching and rendering
- Recharts `BarChart` with `Cell`-colored bars
- Tooltip, loading, error, empty states
- Uses `formatCurrency` and same styling patterns

### Task 3: Modify `src/components/react/StatisticsContent.tsx`
- Import `CategoryBarChart`
- Add `<CategoryBarChart>` below the Dynamic Costs chart section
- Pass through filter props (startDate, endDate, accountId)

### Task 4: Verify the build compiles
- Run the build to check for TypeScript errors
- Fix any issues

### Task 5: Create PR
- Branch, commit, push, create PR

### Task 6: Mark issue done
- Post PR URL, verify PR, mark SUP-28 as done

## Success Criteria

1. Statistics page shows "Spending by Category" bar chart below existing charts
2. Chart respects date range and account filters
3. Each bar correctly displays total spend per category
4. Tooltip shows category name, amount (€), and percentage
5. Colors match category scheme
6. Loading/empty/error states behave correctly
7. Existing charts remain unchanged
