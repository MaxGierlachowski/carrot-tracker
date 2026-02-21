-- Prevent duplicate materialized rows for the same recurring template + date.
-- NULL values in recurring_*_id are always distinct, so one-time entries are unaffected.

CREATE UNIQUE INDEX expenses_recurring_unique_idx
  ON public.expenses (recurring_expense_id, expense_date)
  WHERE recurring_expense_id IS NOT NULL;

CREATE UNIQUE INDEX incomes_recurring_unique_idx
  ON public.incomes (recurring_income_id, income_date)
  WHERE recurring_income_id IS NOT NULL;
