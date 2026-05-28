-- Migration: add_category_source_column
-- Description: Adds `category_source` column to expenses and incomes tables
-- to track how each transaction's category was determined.

-- Valid sources: 'ai', 'keyword', 'merchant', 'manual'
-- Product rule: once category_source = 'manual', category must never be
-- overridden by any automated process (AI, keyword matching, merchant inheritance).

-- =============================================================================
-- 1. Add category_source to expenses table
-- =============================================================================

alter table public.expenses
  add column category_source text;

-- Only add the check constraint for non-null values so existing NULL rows work
-- during the backfill window. Once backfilled, the column can be made NOT NULL.
alter table public.expenses
  add constraint expenses_category_source_check
    check (category_source is null or category_source in ('ai', 'keyword', 'merchant', 'manual'));

-- =============================================================================
-- 2. Add category_source to incomes table
-- =============================================================================

alter table public.incomes
  add column category_source text;

alter table public.incomes
  add constraint incomes_category_source_check
    check (category_source is null or category_source in ('ai', 'keyword', 'merchant', 'manual'));

-- =============================================================================
-- 3. Backfill existing rows with 'keyword' (conservative default for legacy data)
-- =============================================================================

update public.expenses set category_source = 'keyword' where category_source is null;
update public.incomes set category_source = 'keyword' where category_source is null;

-- =============================================================================
-- 4. Make category_source NOT NULL after backfill
-- =============================================================================

alter table public.expenses alter column category_source set not null;
alter table public.incomes alter column category_source set not null;

-- =============================================================================
-- 5. Indexes for filtering by category_source
-- =============================================================================

create index expenses_category_source_idx on public.expenses (category_source);
create index incomes_category_source_idx on public.incomes (category_source);
