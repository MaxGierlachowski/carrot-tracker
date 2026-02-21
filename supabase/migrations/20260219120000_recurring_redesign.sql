-- Migration: recurring_redesign
-- Description: Moves recurring expense/income definitions into dedicated template
-- tables and converts the main expenses/incomes tables to hold only individual
-- occurrence rows (one-time or materialized from a recurring template).

-- =============================================================================
-- 1. Create recurring_expenses template table
-- =============================================================================

create table public.recurring_expenses (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,

  description text not null,
  amount numeric(10, 2) not null check (amount > 0),
  category text not null check (category in (
    'food', 'transport', 'shopping', 'bills', 'entertainment', 'health', 'other'
  )),

  frequency text not null check (frequency in ('daily', 'weekly', 'monthly', 'yearly')),
  start_date date not null,
  end_date date,
  excluded_dates jsonb not null default '[]'::jsonb,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint recurring_expenses_end_date_check check (
    end_date is null or end_date >= start_date
  )
);

comment on table public.recurring_expenses is 'Template definitions for recurring expenses';

create index recurring_expenses_user_id_idx on public.recurring_expenses (user_id);
create index recurring_expenses_user_id_start_date_idx
  on public.recurring_expenses (user_id, start_date);

create trigger recurring_expenses_updated_at
  before update on public.recurring_expenses
  for each row
  execute function public.handle_updated_at();

alter table public.recurring_expenses enable row level security;

create policy "Users can view own recurring expenses"
  on public.recurring_expenses for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create own recurring expenses"
  on public.recurring_expenses for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update own recurring expenses"
  on public.recurring_expenses for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own recurring expenses"
  on public.recurring_expenses for delete to authenticated
  using ((select auth.uid()) = user_id);

-- =============================================================================
-- 2. Create recurring_incomes template table
-- =============================================================================

create table public.recurring_incomes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,

  description text not null,
  amount numeric(10, 2) not null check (amount > 0),
  category text not null check (category in (
    'salary', 'freelance', 'investment', 'rental', 'business', 'gift', 'refund', 'other'
  )),

  frequency text not null check (frequency in ('daily', 'weekly', 'monthly', 'yearly')),
  start_date date not null,
  end_date date,
  excluded_dates jsonb not null default '[]'::jsonb,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint recurring_incomes_end_date_check check (
    end_date is null or end_date >= start_date
  )
);

comment on table public.recurring_incomes is 'Template definitions for recurring incomes';

create index recurring_incomes_user_id_idx on public.recurring_incomes (user_id);
create index recurring_incomes_user_id_start_date_idx
  on public.recurring_incomes (user_id, start_date);

create trigger recurring_incomes_updated_at
  before update on public.recurring_incomes
  for each row
  execute function public.handle_updated_at();

alter table public.recurring_incomes enable row level security;

create policy "Users can view own recurring incomes"
  on public.recurring_incomes for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create own recurring incomes"
  on public.recurring_incomes for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update own recurring incomes"
  on public.recurring_incomes for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own recurring incomes"
  on public.recurring_incomes for delete to authenticated
  using ((select auth.uid()) = user_id);

-- =============================================================================
-- 3. Migrate existing recurring rows into the new template tables
-- =============================================================================

insert into public.recurring_expenses (user_id, description, amount, category, frequency, start_date, end_date, created_at, updated_at)
select user_id, description, amount, category, frequency, start_date, end_date, created_at, updated_at
from public.expenses
where is_recurring = true;

insert into public.recurring_incomes (user_id, description, amount, category, frequency, start_date, end_date, created_at, updated_at)
select user_id, description, amount, category, frequency, start_date, end_date, created_at, updated_at
from public.incomes
where is_recurring = true;

-- Remove the migrated recurring rows from the main tables
delete from public.expenses where is_recurring = true;
delete from public.incomes where is_recurring = true;

-- =============================================================================
-- 4. Modify expenses table
-- =============================================================================

-- Drop old constraints
alter table public.expenses drop constraint expenses_one_time_check;
alter table public.expenses drop constraint expenses_recurring_check;
alter table public.expenses drop constraint expenses_end_date_check;

-- Drop old index for recurring
drop index if exists expenses_user_id_recurring_idx;

-- Make expense_date required (all remaining rows are one-time and already have it)
alter table public.expenses alter column expense_date set not null;

-- Remove recurring-specific columns
alter table public.expenses drop column is_recurring;
alter table public.expenses drop column frequency;
alter table public.expenses drop column start_date;
alter table public.expenses drop column end_date;

-- Add FK to recurring template
alter table public.expenses
  add column recurring_expense_id bigint references public.recurring_expenses(id) on delete cascade;

-- Index for materialization duplicate-checking
create index expenses_recurring_lookup_idx
  on public.expenses (user_id, recurring_expense_id, expense_date)
  where recurring_expense_id is not null;

-- =============================================================================
-- 5. Modify incomes table
-- =============================================================================

-- Drop old constraints
alter table public.incomes drop constraint incomes_one_time_check;
alter table public.incomes drop constraint incomes_recurring_check;
alter table public.incomes drop constraint incomes_end_date_check;

-- Drop old index for recurring
drop index if exists incomes_user_id_recurring_idx;

-- Make income_date required
alter table public.incomes alter column income_date set not null;

-- Remove recurring-specific columns
alter table public.incomes drop column is_recurring;
alter table public.incomes drop column frequency;
alter table public.incomes drop column start_date;
alter table public.incomes drop column end_date;

-- Add FK to recurring template
alter table public.incomes
  add column recurring_income_id bigint references public.recurring_incomes(id) on delete cascade;

-- Index for materialization duplicate-checking
create index incomes_recurring_lookup_idx
  on public.incomes (user_id, recurring_income_id, income_date)
  where recurring_income_id is not null;
