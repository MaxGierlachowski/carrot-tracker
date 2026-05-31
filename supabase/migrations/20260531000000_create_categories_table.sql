-- Migration: create_categories_table
-- Description: Creates a dynamic categories table to replace hardcoded CHECK constraints
-- on expenses.category and incomes.category. Supports per-tracker custom categories with emoji icons.

create table public.categories (
  id bigint generated always as identity primary key,
  tracker_id bigint not null,
  name text not null,
  type text not null check (type in ('expense', 'income')),
  emoji text not null default '📌',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_tracker_name_type_unique unique (tracker_id, lower(name), type)
);

comment on table public.categories is 'Per-tracker custom categories with emoji icons';

create index categories_tracker_id_idx on public.categories (tracker_id);
create index categories_tracker_id_type_idx on public.categories (tracker_id, type);

create trigger categories_updated_at
  before update on public.categories
  for each row
  execute function public.handle_updated_at();

-- Backfill default categories for all existing trackers
do $$
declare
  t record;
begin
  for t in select distinct tracker_id from public.expenses where tracker_id is not null
  loop
    insert into public.categories (tracker_id, name, type, emoji) values
      (t.tracker_id, 'food', 'expense', '🍕'),
      (t.tracker_id, 'transport', 'expense', '🚗'),
      (t.tracker_id, 'shopping', 'expense', '🛍️'),
      (t.tracker_id, 'bills', 'expense', '📄'),
      (t.tracker_id, 'entertainment', 'expense', '🎮'),
      (t.tracker_id, 'health', 'expense', '🏥'),
      (t.tracker_id, 'other', 'expense', '📦')
    on conflict (tracker_id, lower(name), type) do nothing;
  end loop;

  for t in select distinct tracker_id from public.incomes where tracker_id is not null
  loop
    insert into public.categories (tracker_id, name, type, emoji) values
      (t.tracker_id, 'salary', 'income', '💼'),
      (t.tracker_id, 'freelance', 'income', '💻'),
      (t.tracker_id, 'investment', 'income', '📈'),
      (t.tracker_id, 'rental', 'income', '🏠'),
      (t.tracker_id, 'business', 'income', '🏢'),
      (t.tracker_id, 'gift', 'income', '🎁'),
      (t.tracker_id, 'refund', 'income', '↩️'),
      (t.tracker_id, 'other', 'income', '📦')
    on conflict (tracker_id, lower(name), type) do nothing;
  end loop;
end $$;

-- Enable RLS
alter table public.categories enable row level security;

-- RLS: users can read categories for trackers they're members of
create policy "Users can view categories for their trackers"
  on public.categories
  for select
  to authenticated
  using (
    exists (
      select 1 from public.tracker_memberships
      where tracker_memberships.tracker_id = categories.tracker_id
        and tracker_memberships.user_id = (select auth.uid())
    )
  );

-- RLS: users can insert categories for trackers they're members of
create policy "Users can create categories for their trackers"
  on public.categories
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.tracker_memberships
      where tracker_memberships.tracker_id = categories.tracker_id
        and tracker_memberships.user_id = (select auth.uid())
    )
  );

-- Drop CHECK constraints on category columns
alter table public.expenses drop constraint if exists expenses_category_check;
alter table public.incomes drop constraint if exists incomes_category_check;
