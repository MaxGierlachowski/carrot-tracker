-- Migration: multi_account_support
-- Description: Adds account support for tracking multiple bank accounts within a tracker
-- Each account has a name and optional IBAN for automatic statement matching

-- =============================================================================
-- 1. Create accounts table
-- =============================================================================

create table public.accounts (
  id bigint generated always as identity primary key,
  tracker_id bigint not null references public.trackers(id) on delete cascade,
  name text not null,
  iban text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  
  -- Ensure unique account names within a tracker
  constraint unique_account_name_per_tracker unique (tracker_id, name)
);

comment on table public.accounts is 'Bank accounts within a tracker for organizing transactions';

-- Index for faster lookups by tracker
create index accounts_tracker_id_idx on public.accounts (tracker_id);

-- Index for IBAN lookups (useful for automatic statement matching)
create index accounts_iban_idx on public.accounts (iban) where iban is not null;

-- =============================================================================
-- 2. Add account_id to transaction tables
-- =============================================================================

-- Add account_id column to expenses
alter table public.expenses 
  add column account_id bigint references public.accounts(id) on delete set null;

-- Add account_id column to incomes
alter table public.incomes 
  add column account_id bigint references public.accounts(id) on delete set null;

-- Add account_id column to recurring tables
alter table public.recurring_expenses 
  add column account_id bigint references public.accounts(id) on delete set null;

alter table public.recurring_incomes 
  add column account_id bigint references public.accounts(id) on delete set null;

-- Create indexes for the new columns
 create index expenses_account_id_idx on public.expenses (account_id);
create index incomes_account_id_idx on public.incomes (account_id);
create index recurring_expenses_account_id_idx on public.recurring_expenses (account_id);
create index recurring_incomes_account_id_idx on public.recurring_incomes (account_id);

-- =============================================================================
-- 3. Create updated_at trigger for accounts
-- =============================================================================

create trigger accounts_updated_at
  before update on public.accounts
  for each row
  execute function public.handle_updated_at();

-- =============================================================================
-- 4. Migrate existing data - create default accounts for each tracker
-- =============================================================================

-- Create a default account for each tracker
insert into public.accounts (tracker_id, name, iban)
select 
  t.id as tracker_id,
  'Main Account' as name,
  null as iban
from public.trackers t
on conflict do nothing;

-- Update expenses with default account_id
update public.expenses e
set account_id = a.id
from public.accounts a
where e.tracker_id = a.tracker_id
and a.name = 'Main Account';

-- Update incomes with default account_id
update public.incomes i
set account_id = a.id
from public.accounts a
where i.tracker_id = a.tracker_id
and a.name = 'Main Account';

-- Update recurring_expenses with default account_id
update public.recurring_expenses re
set account_id = a.id
from public.accounts a
where re.tracker_id = a.tracker_id
and a.name = 'Main Account';

-- Update recurring_incomes with default account_id
update public.recurring_incomes ri
set account_id = a.id
from public.accounts a
where ri.tracker_id = a.tracker_id
and a.name = 'Main Account';

-- =============================================================================
-- 5. Enable Row Level Security (RLS) on accounts
-- =============================================================================

alter table public.accounts enable row level security;

-- Users can view accounts for trackers they are members of
CREATE POLICY "Members can view tracker accounts"
  ON public.accounts
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = accounts.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

-- Members can create accounts for their trackers
CREATE POLICY "Members can create tracker accounts"
  ON public.accounts
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = accounts.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

-- Members can update accounts for their trackers
CREATE POLICY "Members can update tracker accounts"
  ON public.accounts
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = accounts.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

-- Only owners can delete accounts
CREATE POLICY "Owners can delete tracker accounts"
  ON public.accounts
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = accounts.tracker_id
      AND tm.user_id = (select auth.uid())
      AND tm.role = 'owner'
    )
  );

-- =============================================================================
-- 6. Grant permissions
-- =============================================================================

GRANT ALL ON public.accounts TO authenticated;
GRANT USAGE ON SEQUENCE public.accounts_id_seq TO authenticated;

-- =============================================================================
-- 7. Create helper function to find account by IBAN
-- =============================================================================

CREATE OR REPLACE FUNCTION public.find_account_by_iban(tracker_id_param bigint, iban_param text)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT a.id
  FROM public.accounts a
  WHERE a.tracker_id = tracker_id_param
    AND a.iban = iban_param
  LIMIT 1;
$$;

comment on function public.find_account_by_iban is 'Finds an account within a tracker by its IBAN for automatic statement matching';
