# Edit Expenses & Income - Implementation Plan

**Status:** Ready for Implementation  
**Created:** 2026-03-28  
**Last Updated:** 2026-03-28

---

## User Requirements Clarification

Based on discussion, the following UX decisions have been made:

1. **Modal Type:** Full-screen modal with single X button in top-right corner
2. **Series Split Date:** Current entry's date (inclusive) when editing "future only"
3. **Type Conversion:** Requires explicit confirmation dialog

---

## Architecture Overview

### Edit Modes

All edits support three modes:
- **`single`** - Edit only this specific instance
- **`all`** - Edit entire series (all past and future occurrences)
- **`future`** - Edit from current entry forward (splits series at current date)

### Type Conversion Handling

When user changes between one-time ↔ recurring during edit:

| Direction | Behavior | Confirmation Required |
|-----------|----------|----------------------|
| One-time → Recurring | Create new recurring template starting at current date | Yes |
| Recurring (single) → One-time | Detach from series, add date to excluded_dates | Yes |
| Recurring (series) → One-time | Convert all selected occurrences to individual entries, delete series | Yes |

---

## Phase 1: API Endpoints

### 1.1 Expense PUT Endpoint

**File:** `src/pages/api/expenses/[id].ts`

Add PUT handler supporting:
- Request body: `EditExpenseRequest` interface
- Query param: `mode` (single | all | future)
- Type conversion: `convertToRecurring` boolean flag

**Logic:**
```
IF mode = single AND NOT convertToRecurring:
  - Update expenses row directly
  
IF mode = single AND convertToRecurring = true:
  - Create new recurring_expenses template
  - Update expenses row to link to new template
  - Add current date to old template's excluded_dates (if had recurring_id)

IF mode = all OR future:
  - IF convertToRecurring = true (was one-time):
    - Create new recurring template
    - Update current expense to link to template
  - ELSE IF was already recurring:
    - IF mode = future:
      - Update existing template's end_date to day before current
      - Create new template from current date with updated values
    - IF mode = all:
      - Update existing template with new values
```

### 1.2 Income PUT Endpoint

**File:** `src/pages/api/incomes/[id].ts`

Identical structure to expense PUT endpoint, adapted for income tables.

---

## Phase 2: Form Components

### 2.1 Enhanced ExpenseForm.tsx

**New Props Interface:**
```typescript
interface ExpenseFormProps {
  redirectOnSuccess?: string;
  // Edit mode props
  expense?: Expense;           // Pre-populated expense data
  mode?: "create" | "edit";    // Form mode
  editMode?: "single" | "all" | "future"; // For recurring edits
  onCancel?: () => void;       // Close modal callback
  onSuccess?: () => void;      // Success callback
}
```

**Modifications Required:**

1. **State Initialization:**
   - If `expense` prop provided, pre-populate all form fields
   - Detect if editing one-time vs recurring based on `expense.recurring_expense_id`

2. **Type Conversion Detection:**
   - Track original type (one-time vs recurring)
   - Compare with current tab selection on submit
   - If changed, show confirmation dialog

3. **Submission Logic:**
   - If `mode = edit`: PUT request instead of POST
   - Include `editMode` in query params
   - Include `convertToRecurring` flag if type changed

4. **UI Adjustments for Edit Mode:**
   - Change submit button text: "Save Changes" vs "Add Expense"
   - Show "Cancel" button when in edit mode
   - Show edit mode indicator in header

### 2.2 Enhanced IncomeForm.tsx

Identical modifications to ExpenseForm.tsx, adapted for income types.

---

## Phase 3: Edit Recurring Dialog

**File:** `src/components/react/EditRecurringDialog.tsx`

**Purpose:** Choose between editing single instance or series

**Props Interface:**
```typescript
interface EditRecurringDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectMode: (mode: "single" | "series") => void;
  itemType: "expense" | "income";
}
```

**UI:**
- Title: "Edit recurring [expense/income]"
- Description: "This [expense/income] is part of a recurring series. What would you like to edit?"
- Two primary action buttons:
  1. "Edit this entry only" (calls onSelectMode("single"))
  2. "Edit the series" (calls onSelectMode("series"))
- Cancel button in footer

---

## Phase 4: Full-Screen Edit Modal

**File:** `src/components/react/EditEntryModal.tsx`

**Purpose:** Wrapper component for full-screen edit experience

**Props Interface:**
```typescript
interface EditEntryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: Expense | Income | null;
  type: "expense" | "income";
  editMode: "single" | "all" | "future";
  onSuccess: () => void;
}
```

**UI Design:**
- Full viewport coverage (100vw x 100vh)
- Semi-transparent backdrop
- White card centered or full-height container
- Single X button in top-right corner (fixed position)
- Contains ExpenseForm or IncomeForm based on type
- Form pre-populated with entry data

**Accessibility:**
- Focus trap within modal
- Escape key closes modal
- ARIA attributes for dialog role

---

## Phase 5: Series Scope Selector

**Component:** Inline within ExpenseForm/IncomeForm when editing series

**Condition:** Show only when `mode = "edit"` AND `editMode` is set AND editing a series

**UI:**
```
Apply changes to:
○ All events in series (past and future)
○ Future events only (from [DATE] onwards)
```

- Radio button group
- Date shown in "Future events only" option is current entry's date
- Default selection: "Future events only" (safer default)

---

## Phase 6: Type Conversion Confirmation Dialog

**Component:** Reusable confirmation dialog

**File:** `src/components/react/TypeConversionDialog.tsx`

**Trigger:** When form submission detects type change (one-time ↔ recurring)

**Props Interface:**
```typescript
interface TypeConversionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  fromType: "one-time" | "recurring";
  toType: "one-time" | "recurring";
  itemType: "expense" | "income";
}
```

**Messages:**

| Conversion | Message |
|-----------|---------|
| One-time → Recurring | "This will convert this [expense/income] to a recurring series starting from [DATE]. Are you sure?" |
| Recurring → One-time | "This will detach this entry from the recurring series and make it a one-time [expense/income]. The series will continue without this entry. Are you sure?" |

---

## Phase 7: Table Modifications

### 7.1 ExpenseTable.tsx

**Add:**
1. Edit button in each row (next to delete button)
2. State for managing edit flow:
   - `editingExpense: Expense | null`
   - `showRecurringEditDialog: boolean`
   - `selectedEditMode: "single" | "all" | "future" | null`

**Edit Flow:**
1. User clicks edit button on expense row
2. IF expense.recurring_expense_id:
   - Set `editingExpense` and show `EditRecurringDialog`
   - User selects "single" or "series"
   - If "series", show `EditEntryModal` with `editMode = "future"` (default)
   - If "single", show `EditEntryModal` with `editMode = "single"`
3. ELSE (one-time expense):
   - Show `EditEntryModal` with `editMode = "single"`

### 7.2 IncomeTable.tsx

Identical modifications to ExpenseTable.tsx

---

## Phase 8: State Management & Events

**New Custom Events:**
- `expense-updated` - Dispatched after successful edit
- `income-updated` - Dispatched after successful edit

**Event Handling:**
- Tables listen for update events and refresh data
- Summary card should also refresh on these events

---

## File Structure

```
src/
├── components/
│   └── react/
│       ├── ExpenseForm.tsx           (MODIFY)
│       ├── IncomeForm.tsx            (MODIFY)
│       ├── ExpenseTable.tsx          (MODIFY)
│       ├── IncomeTable.tsx           (MODIFY)
│       ├── EditEntryModal.tsx        (CREATE)
│       ├── EditRecurringDialog.tsx   (CREATE)
│       └── TypeConversionDialog.tsx  (CREATE)
├── pages/
│   └── api/
│       ├── expenses/
│       │   └── [id].ts               (MODIFY - add PUT)
│       └── incomes/
│           └── [id].ts               (MODIFY - add PUT)
└── lib/
    └── edit-types.ts                 (CREATE - shared types)
```

---

## Type Definitions

**File:** `src/lib/edit-types.ts`

```typescript
export type EditMode = "single" | "all" | "future";

export interface EditExpenseRequest {
  description: string;
  amount: number;
  category: string;
  expense_date: string;
  is_recurring: boolean;
  // Recurring fields (if converting or editing series)
  frequency?: string;
  start_date?: string;
  end_date?: string | null;
  // Flags
  convert_to_recurring?: boolean;
}

export interface EditIncomeRequest {
  description: string;
  amount: number;
  category: string;
  income_date: string;
  is_recurring: boolean;
  // Recurring fields
  frequency?: string;
  start_date?: string;
  end_date?: string | null;
  // Flags
  convert_to_recurring?: boolean;
}
```

---

## Implementation Order

1. **Create type definitions** (`src/lib/edit-types.ts`)
2. **Create PUT endpoints** (expense and income)
3. **Create new UI components:**
   - `EditRecurringDialog.tsx`
   - `TypeConversionDialog.tsx`
   - `EditEntryModal.tsx`
4. **Modify forms** (ExpenseForm, IncomeForm) to support edit mode
5. **Modify tables** (ExpenseTable, IncomeTable) to add edit buttons
6. **Test all scenarios:**
   - Edit one-time expense
   - Edit recurring single instance
   - Edit recurring series (all)
   - Edit recurring series (future)
   - Type conversions (both directions)

---

## Testing Scenarios

### One-Time Expense Edit
- [ ] Edit description, amount, category, date
- [ ] Convert to recurring (confirmation shown)
- [ ] Verify data persists correctly

### Recurring Expense - Single Instance Edit
- [ ] Edit single instance fields
- [ ] Verify only that instance changes
- [ ] Verify series continues unchanged
- [ ] Convert to one-time (confirmation shown)

### Recurring Expense - Series Edit (All)
- [ ] Edit template fields
- [ ] Verify all instances update
- [ ] Convert entire series to one-time entries (confirmation shown)

### Recurring Expense - Series Edit (Future)
- [ ] Edit from current date forward
- [ ] Verify historical entries unchanged
- [ ] Verify new template created from current date
- [ ] Verify old template ends before current date

### Type Conversion Scenarios
- [ ] One-time → Recurring (single edit)
- [ ] One-time → Recurring (series edit)
- [ ] Recurring → One-time (single instance)
- [ ] Recurring → One-time (series)

### Income Scenarios
- [ ] All above scenarios for income

---

## UX Flow Diagram

```
User clicks Edit
      │
      ▼
Is Recurring? ──NO──► Open EditEntryModal
      │                    (single mode)
      │
     YES
      │
      ▼
Show EditRecurringDialog
      │
      ├───────► "Edit this entry only" ──► EditEntryModal (single mode)
      │
      └───────► "Edit the series" ───────► EditEntryModal 
                                                │
                                                ▼
                                         Show scope selector:
                                         • All events
                                         • Future only (default)
                                                │
                                                ▼
                                         User edits form
                                                │
                                                ▼
                                         Type changed? ──NO──► Save
                                                │
                                               YES
                                                │
                                                ▼
                                         Show TypeConversionDialog
                                                │
                                                ▼
                                         Confirmed? ──YES──► Save
                                                │
                                               NO
                                                │
                                                ▼
                                            Return to form
```

---

## Notes

- **Backward Compatibility:** All changes are additive; existing create functionality remains unchanged
- **Error Handling:** Follow existing patterns (toast notifications, inline errors)
- **Loading States:** Show loading spinners during API calls
- **Optimistic Updates:** Consider optimistic UI updates for better UX
- **Validation:** Reuse existing validation logic from create forms
