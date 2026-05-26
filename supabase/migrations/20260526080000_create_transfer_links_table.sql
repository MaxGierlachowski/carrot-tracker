-- Migration: create_transfer_links_table
-- Description: Create transfer_links table to track matched transfers between accounts

-- =============================================================================
-- 1. Create transfer_links table
-- =============================================================================

create table public.transfer_links (
  id bigint generated always as identity primary key,
  tracker_id bigint not null references public.trackers(id) on delete cascade,
  expense_transaction_id bigint not null references public.expenses(id) on delete cascade,
  income_transaction_id bigint not null references public.incomes(id) on delete cascade,
  confidence integer not null default 0 check (confidence >= 0 and confidence <= 100),
  matched_by text not null default 'auto' check (matched_by in ('auto', 'manual')),
  status text not null default 'active' check (status in ('active', 'unlinked')),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  
  constraint unique_expense_link unique (expense_transaction_id),
  constraint unique_income_link unique (income_transaction_id)
);

comment on table public.transfer_links is 'Stores detected and manually created transfer links between expense and income transactions across accounts';
comment on column public.transfer_links.confidence is 'Match confidence score 0-100';
comment on column public.transfer_links.matched_by is 'Whether the link was auto-detected or manually created';
comment on column public.transfer_links.status is 'Link status: active or unlinked (prevents future re-matching)';

-- Indexes for common queries
create index transfer_links_tracker_id_idx on public.transfer_links (tracker_id);
create index transfer_links_expense_transaction_id_idx on public.transfer_links (expense_transaction_id);
create index transfer_links_income_transaction_id_idx on public.transfer_links (income_transaction_id);
create index transfer_links_status_idx on public.transfer_links (status);
create index transfer_links_user_id_idx on public.transfer_links (user_id);

-- =============================================================================
-- 2. Create updated_at trigger
-- =============================================================================

create trigger transfer_links_updated_at
  before update on public.transfer_links
  for each row
  execute function public.handle_updated_at();

-- =============================================================================
-- 3. Enable Row Level Security (RLS)
-- =============================================================================

alter table public.transfer_links enable row level security;

-- Users can view transfer links for trackers they are members of
CREATE POLICY "Members can view transfer links"
  ON public.transfer_links
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = transfer_links.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

-- Authenticated users can create transfer links for their own trackers
CREATE POLICY "Members can create transfer links"
  ON public.transfer_links
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = transfer_links.tracker_id
      AND tm.user_id = (select auth.uid())
    )
    AND (select auth.uid()) = user_id
  );

-- Authenticated users can update their own transfer links
CREATE POLICY "Members can update transfer links"
  ON public.transfer_links
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = transfer_links.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

-- Authenticated users can delete their own transfer links
CREATE POLICY "Members can delete transfer links"
  ON public.transfer_links
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = transfer_links.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

-- =============================================================================
-- 4. Grant permissions
-- =============================================================================

GRANT ALL ON public.transfer_links TO authenticated;
GRANT USAGE ON SEQUENCE public.transfer_links_id_seq TO authenticated;
