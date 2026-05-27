-- Migration: add_merchant_category_constraint
-- Description: Normalize category values on merchants table.
-- Category validation is enforced at the application layer (src/lib/ai/prompts.ts,
-- src/lib/merchants/enrichment.ts) to avoid code-DB coupling.
-- No CHECK constraint is applied to the column — this prevents deploy failures
-- when category enums change in application code.

-- =============================================================================
-- 1. Normalize existing data to known categories
-- =============================================================================

update public.merchants
  set category = 'other'
  where category is not null
    and category not in (
      'food', 'transport', 'shopping', 'bills', 'entertainment', 'health',
      'salary', 'freelance', 'investment', 'rental', 'business', 'gift', 'refund',
      'other'
    );
