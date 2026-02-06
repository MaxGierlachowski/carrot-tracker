-- Migration: create_expenses_table
-- Description: Creates the expenses table supporting both one-time and recurring expenses
-- with Row Level Security (RLS) policies for multi-tenant data isolation.

-- =============================================================================
-- 1. Create the expenses table
-- =============================================================================
-- Single table design with a boolean discriminator for one-time vs recurring.
-- Following Postgres best practices:
--   - bigint identity for PK (SQL-standard, no fragmentation)
--   - text instead of varchar (same performance, no arbitrary limits)
--   - numeric(10,2) for monetary amounts (exact decimal arithmetic)
--   - timestamptz for timestamps (timezone-aware)
--   - check constraints for enum-like values
-- =============================================================================

create table public.expenses (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,

  -- Shared fields
  description text not null,
  amount numeric(10, 2) not null check (amount > 0),
  category text not null check (category in (
    'food', 'transport', 'shopping', 'bills', 'entertainment', 'health', 'other'
  )),

  -- Type discriminator
  is_recurring boolean not null default false,

  -- One-time expense fields
  expense_date date,

  -- Recurring expense fields
  frequency text check (frequency in ('daily', 'weekly', 'monthly', 'yearly')),
  start_date date,
  end_date date,

  -- Timestamps
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Constraints: ensure correct fields are set based on expense type
  constraint expenses_one_time_check check (
    is_recurring = true or (
      expense_date is not null
      and frequency is null
      and start_date is null
      and end_date is null
    )
  ),
  constraint expenses_recurring_check check (
    is_recurring = false or (
      frequency is not null
      and start_date is not null
      and expense_date is null
    )
  ),
  constraint expenses_end_date_check check (
    end_date is null or end_date >= start_date
  )
);

-- Add table comment
comment on table public.expenses is 'Stores both one-time and recurring user expenses';

-- =============================================================================
-- 2. Create indexes following best practices
-- =============================================================================
-- Index on user_id: critical for RLS policy performance and FK lookups
-- Composite index on (user_id, created_at): optimizes common query pattern
-- Partial index on recurring expenses: optimizes filtered queries

create index expenses_user_id_idx on public.expenses (user_id);
create index expenses_user_id_created_at_idx on public.expenses (user_id, created_at desc);
create index expenses_user_id_recurring_idx on public.expenses (user_id, start_date)
  where is_recurring = true;

-- =============================================================================
-- 3. Create updated_at trigger
-- =============================================================================

create or replace function public.handle_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger expenses_updated_at
  before update on public.expenses
  for each row
  execute function public.handle_updated_at();

-- =============================================================================
-- 4. Enable Row Level Security (RLS)
-- =============================================================================
-- Following RLS best practices:
--   - Wrap auth.uid() in (select ...) for performance (called once, cached)
--   - Separate policies for each operation (SELECT, INSERT, UPDATE, DELETE)
--   - Grant to authenticated role only

alter table public.expenses enable row level security;

-- Policy: Users can only read their own expenses
create policy "Users can view own expenses"
  on public.expenses
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Policy: Users can only insert expenses for themselves
create policy "Users can create own expenses"
  on public.expenses
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

-- Policy: Users can only update their own expenses
create policy "Users can update own expenses"
  on public.expenses
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Policy: Users can only delete their own expenses
create policy "Users can delete own expenses"
  on public.expenses
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
