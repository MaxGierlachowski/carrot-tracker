-- Migration: create_incomes_table
-- Description: Creates the incomes table supporting both one-time and recurring incomes
-- with Row Level Security (RLS) policies for multi-tenant data isolation.

-- =============================================================================
-- 1. Create the incomes table
-- =============================================================================
-- Single table design with a boolean discriminator for one-time vs recurring.
-- Following Postgres best practices:
--   - bigint identity for PK (SQL-standard, no fragmentation)
--   - text instead of varchar (same performance, no arbitrary limits)
--   - numeric(10,2) for monetary amounts (exact decimal arithmetic)
--   - timestamptz for timestamps (timezone-aware)
--   - check constraints for enum-like values

create table public.incomes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,

  -- Shared fields
  description text not null,
  amount numeric(10, 2) not null check (amount > 0),
  category text not null check (category in (
    'salary', 'freelance', 'investment', 'rental', 'business', 'gift', 'refund', 'other'
  )),

  -- Type discriminator
  is_recurring boolean not null default false,

  -- One-time income fields
  income_date date,

  -- Recurring income fields
  frequency text check (frequency in ('daily', 'weekly', 'monthly', 'yearly')),
  start_date date,
  end_date date,

  -- Timestamps
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Constraints: ensure correct fields are set based on income type
  constraint incomes_one_time_check check (
    is_recurring = true or (
      income_date is not null
      and frequency is null
      and start_date is null
      and end_date is null
    )
  ),
  constraint incomes_recurring_check check (
    is_recurring = false or (
      frequency is not null
      and start_date is not null
      and income_date is null
    )
  ),
  constraint incomes_end_date_check check (
    end_date is null or end_date >= start_date
  )
);

-- Add table comment
comment on table public.incomes is 'Stores both one-time and recurring user incomes';

-- =============================================================================
-- 2. Create indexes following best practices
-- =============================================================================
-- Index on user_id: critical for RLS policy performance and FK lookups
-- Composite index on (user_id, created_at): optimizes common query pattern
-- Partial index on recurring incomes: optimizes filtered queries

create index incomes_user_id_idx on public.incomes (user_id);
create index incomes_user_id_created_at_idx on public.incomes (user_id, created_at desc);
create index incomes_user_id_recurring_idx on public.incomes (user_id, start_date)
  where is_recurring = true;

-- =============================================================================
-- 3. Create updated_at trigger (reuse existing function)
-- =============================================================================

create trigger incomes_updated_at
  before update on public.incomes
  for each row
  execute function public.handle_updated_at();

-- =============================================================================
-- 4. Enable Row Level Security (RLS)
-- =============================================================================
-- Following RLS best practices:
--   - Wrap auth.uid() in (select ...) for performance (called once, cached)
--   - Separate policies for each operation (SELECT, INSERT, UPDATE, DELETE)
--   - Grant to authenticated role only

alter table public.incomes enable row level security;

-- Policy: Users can only read their own incomes
create policy "Users can view own incomes"
  on public.incomes
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Policy: Users can only insert incomes for themselves
create policy "Users can create own incomes"
  on public.incomes
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

-- Policy: Users can only update their own incomes
create policy "Users can update own incomes"
  on public.incomes
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Policy: Users can only delete their own incomes
create policy "Users can delete own incomes"
  on public.incomes
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
