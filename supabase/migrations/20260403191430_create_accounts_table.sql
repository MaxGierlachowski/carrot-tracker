-- Migration: create_accounts_table
-- Description: Create accounts table to support bank account tracking per tracker

-- =============================================================================
-- 1. Create accounts table
-- =============================================================================

create table public.accounts (
  id bigint generated always as identity primary key,
  tracker_id bigint not null references public.trackers(id) on delete cascade,
  name text not null check (char_length(name) <= 255),
  iban text null check (char_length(iban) <= 34),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.accounts is 'Bank accounts associated with trackers for reconciliation and tracking';
comment on column public.accounts.name is 'Display name for the account';
comment on column public.accounts.iban is 'Optional IBAN for the account (max 34 characters)';

-- Index for faster lookups by tracker
create index accounts_tracker_id_idx on public.accounts (tracker_id);

-- =============================================================================
-- 2. Create updated_at trigger
-- =============================================================================

create trigger accounts_updated_at
  before update on public.accounts
  for each row
  execute function public.handle_updated_at();

-- =============================================================================
-- 3. Enable Row Level Security (RLS)
-- =============================================================================

alter table public.accounts enable row level security;

-- =============================================================================
-- 4. Create RLS Policies
-- =============================================================================

-- Users can view accounts belonging to trackers they are members of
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

-- Users can create accounts for trackers they are members of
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

-- Users can update accounts for trackers they are members of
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

-- Users can delete accounts for trackers they are members of
CREATE POLICY "Members can delete tracker accounts"
  ON public.accounts
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = accounts.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

-- =============================================================================
-- 5. Grant permissions
-- =============================================================================

GRANT ALL ON public.accounts TO authenticated;
GRANT USAGE ON SEQUENCE public.accounts_id_seq TO authenticated;
