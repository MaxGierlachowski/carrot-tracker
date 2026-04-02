-- Migration: multi_user_tracker_schema
-- Description: Implements multi-user tracker support with trackers, memberships, and invitations
-- Following Supabase Postgres best practices for RLS and performance

-- =============================================================================
-- 1. Create tracker_role enum
-- =============================================================================

create type public.tracker_role as enum ('owner', 'member');

comment on type public.tracker_role is 'Role for tracker membership: owner has full control, member has limited access';

-- =============================================================================
-- 2. Create trackers table
-- =============================================================================

create table public.trackers (
  id bigint generated always as identity primary key,
  name text not null default 'My Tracker',
  created_by_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.trackers is 'Trackers are containers for expenses and incomes that can be shared among multiple users';

-- Index for faster lookups by creator
create index trackers_created_by_user_id_idx on public.trackers (created_by_user_id);

-- =============================================================================
-- 3. Create tracker_memberships table (many-to-many)
-- =============================================================================

create table public.tracker_memberships (
  tracker_id bigint not null references public.trackers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.tracker_role not null default 'member',
  invited_by_user_id uuid references auth.users(id) on delete set null,
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  
  primary key (tracker_id, user_id)
);

comment on table public.tracker_memberships is 'Links users to trackers with their role (owner or member)';

-- Indexes for membership lookups
create index tracker_memberships_user_id_idx on public.tracker_memberships (user_id);
create index tracker_memberships_tracker_id_idx on public.tracker_memberships (tracker_id);
create index tracker_memberships_role_idx on public.tracker_memberships (role);

-- =============================================================================
-- 4. Create tracker_invitations table
-- =============================================================================

create table public.tracker_invitations (
  id bigint generated always as identity primary key,
  tracker_id bigint not null references public.trackers(id) on delete cascade,
  invited_email text not null,
  invited_by_user_id uuid not null references auth.users(id) on delete cascade,
  token uuid not null default gen_random_uuid(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'expired')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  
  -- Ensure one pending invitation per email per tracker
  constraint unique_pending_invitation unique (tracker_id, invited_email, status)
  deferrable initially deferred
);

comment on table public.tracker_invitations is 'Stores pending and historical invitations to join trackers';

-- Indexes for invitation lookups
create index tracker_invitations_tracker_id_idx on public.tracker_invitations (tracker_id);
create index tracker_invitations_token_idx on public.tracker_invitations (token);
create index tracker_invitations_invited_email_idx on public.tracker_invitations (invited_email) where status = 'pending';
create index tracker_invitations_status_idx on public.tracker_invitations (status);

-- =============================================================================
-- 5. Add tracker_id to expenses and incomes tables
-- =============================================================================

-- Add tracker_id column to expenses
alter table public.expenses 
  add column tracker_id bigint references public.trackers(id) on delete cascade;

-- Add tracker_id column to incomes
alter table public.incomes 
  add column tracker_id bigint references public.trackers(id) on delete cascade;

-- Add tracker_id column to recurring tables
alter table public.recurring_expenses 
  add column tracker_id bigint references public.trackers(id) on delete cascade;

alter table public.recurring_incomes 
  add column tracker_id bigint references public.trackers(id) on delete cascade;

-- Create indexes for the new columns
create index expenses_tracker_id_idx on public.expenses (tracker_id);
create index incomes_tracker_id_idx on public.incomes (tracker_id);
create index recurring_expenses_tracker_id_idx on public.recurring_expenses (tracker_id);
create index recurring_incomes_tracker_id_idx on public.recurring_incomes (tracker_id);

-- =============================================================================
-- 6. Create updated_at triggers
-- =============================================================================

create trigger trackers_updated_at
  before update on public.trackers
  for each row
  execute function public.handle_updated_at();

create trigger tracker_memberships_updated_at
  before update on public.tracker_memberships
  for each row
  execute function public.handle_updated_at();

-- =============================================================================
-- 7. Migrate existing data
-- =============================================================================
-- Each existing user gets their own tracker with all their data migrated

-- Create a tracker for each user who has expenses or incomes
insert into public.trackers (name, created_by_user_id)
select 
  'My Tracker' as name,
  user_id as created_by_user_id
from (
  select distinct user_id from public.expenses
  union
  select distinct user_id from public.incomes
) as users
on conflict do nothing;

-- Create owner memberships for all tracker creators
insert into public.tracker_memberships (tracker_id, user_id, role)
select 
  t.id as tracker_id,
  t.created_by_user_id as user_id,
  'owner' as role
from public.trackers t
on conflict do nothing;

-- Update expenses with tracker_id
update public.expenses e
set tracker_id = t.id
from public.trackers t
where e.user_id = t.created_by_user_id;

-- Update incomes with tracker_id
update public.incomes i
set tracker_id = t.id
from public.trackers t
where i.user_id = t.created_by_user_id;

-- Update recurring_expenses with tracker_id
update public.recurring_expenses re
set tracker_id = t.id
from public.trackers t
where re.user_id = t.created_by_user_id;

-- Update recurring_incomes with tracker_id
update public.recurring_incomes ri
set tracker_id = t.id
from public.trackers t
where ri.user_id = t.created_by_user_id;

-- =============================================================================
-- 8. Make tracker_id NOT NULL after migration
-- =============================================================================

-- Add NOT NULL constraints now that all data is migrated
alter table public.expenses alter column tracker_id set not null;
alter table public.incomes alter column tracker_id set not null;
alter table public.recurring_expenses alter column tracker_id set not null;
alter table public.recurring_incomes alter column tracker_id set not null;

-- =============================================================================
-- 9. Enable Row Level Security (RLS)
-- =============================================================================

-- Enable RLS on new tables
alter table public.trackers enable row level security;
alter table public.tracker_memberships enable row level security;
alter table public.tracker_invitations enable row level security;

-- Trackers policies
-- Users can view trackers they are members of
CREATE POLICY "Users can view own trackers"
  ON public.trackers
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = trackers.id
      AND tm.user_id = (select auth.uid())
    )
  );

-- Users can create trackers (they become owner automatically via trigger or app logic)
CREATE POLICY "Users can create trackers"
  ON public.trackers
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = created_by_user_id);

-- Only owners can update their trackers
CREATE POLICY "Owners can update trackers"
  ON public.trackers
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = trackers.id
      AND tm.user_id = (select auth.uid())
      AND tm.role = 'owner'
    )
  );

-- Only owners can delete their trackers
CREATE POLICY "Owners can delete trackers"
  ON public.trackers
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = trackers.id
      AND tm.user_id = (select auth.uid())
      AND tm.role = 'owner'
    )
  );

-- Tracker memberships policies
-- Users can view memberships for trackers they belong to
CREATE POLICY "Users can view tracker memberships"
  ON public.tracker_memberships
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = tracker_memberships.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

-- Only owners can add members
CREATE POLICY "Owners can create memberships"
  ON public.tracker_memberships
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = tracker_memberships.tracker_id
      AND tm.user_id = (select auth.uid())
      AND tm.role = 'owner'
    )
  );

-- Only owners can update memberships (change roles)
CREATE POLICY "Owners can update memberships"
  ON public.tracker_memberships
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = tracker_memberships.tracker_id
      AND tm.user_id = (select auth.uid())
      AND tm.role = 'owner'
    )
  );

-- Only owners can remove members
CREATE POLICY "Owners can delete memberships"
  ON public.tracker_memberships
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = tracker_memberships.tracker_id
      AND tm.user_id = (select auth.uid())
      AND tm.role = 'owner'
    )
  );

-- Tracker invitations policies
-- Users can view invitations for trackers they own
CREATE POLICY "Owners can view invitations"
  ON public.tracker_invitations
  FOR SELECT
  TO authenticated
  USING (
    invited_email = (select auth.email())
    OR
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = tracker_invitations.tracker_id
      AND tm.user_id = (select auth.uid())
      AND tm.role = 'owner'
    )
  );

-- Only owners can create invitations
CREATE POLICY "Owners can create invitations"
  ON public.tracker_invitations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = tracker_invitations.tracker_id
      AND tm.user_id = (select auth.uid())
      AND tm.role = 'owner'
    )
  );

-- Invitees can update invitations (accept/decline)
-- Owners can update invitations (revoke)
CREATE POLICY "Users can update invitations"
  ON public.tracker_invitations
  FOR UPDATE
  TO authenticated
  USING (
    invited_email = (select auth.email())
    OR
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = tracker_invitations.tracker_id
      AND tm.user_id = (select auth.uid())
      AND tm.role = 'owner'
    )
  );

-- Only owners can delete invitations
CREATE POLICY "Owners can delete invitations"
  ON public.tracker_invitations
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = tracker_invitations.tracker_id
      AND tm.user_id = (select auth.uid())
      AND tm.role = 'owner'
    )
  );

-- =============================================================================
-- 10. Update expenses RLS to use tracker membership
-- =============================================================================

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view own expenses" ON public.expenses;
DROP POLICY IF EXISTS "Users can create own expenses" ON public.expenses;
DROP POLICY IF EXISTS "Users can update own expenses" ON public.expenses;
DROP POLICY IF EXISTS "Users can delete own expenses" ON public.expenses;

-- New policies based on tracker membership
CREATE POLICY "Members can view tracker expenses"
  ON public.expenses
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = expenses.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Members can create tracker expenses"
  ON public.expenses
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = expenses.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Members can update tracker expenses"
  ON public.expenses
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = expenses.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Members can delete tracker expenses"
  ON public.expenses
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = expenses.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

-- =============================================================================
-- 11. Update incomes RLS to use tracker membership
-- =============================================================================

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view own incomes" ON public.incomes;
DROP POLICY IF EXISTS "Users can create own incomes" ON public.incomes;
DROP POLICY IF EXISTS "Users can update own incomes" ON public.incomes;
DROP POLICY IF EXISTS "Users can delete own incomes" ON public.incomes;

-- New policies based on tracker membership
CREATE POLICY "Members can view tracker incomes"
  ON public.incomes
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = incomes.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Members can create tracker incomes"
  ON public.incomes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = incomes.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Members can update tracker incomes"
  ON public.incomes
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = incomes.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Members can delete tracker incomes"
  ON public.incomes
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = incomes.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

-- =============================================================================
-- 12. Update recurring_expenses RLS to use tracker membership
-- =============================================================================

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view own recurring_expenses" ON public.recurring_expenses;
DROP POLICY IF EXISTS "Users can create own recurring_expenses" ON public.recurring_expenses;
DROP POLICY IF EXISTS "Users can update own recurring_expenses" ON public.recurring_expenses;
DROP POLICY IF EXISTS "Users can delete own recurring_expenses" ON public.recurring_expenses;

-- New policies based on tracker membership
CREATE POLICY "Members can view tracker recurring_expenses"
  ON public.recurring_expenses
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = recurring_expenses.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Members can create tracker recurring_expenses"
  ON public.recurring_expenses
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = recurring_expenses.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Members can update tracker recurring_expenses"
  ON public.recurring_expenses
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = recurring_expenses.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Members can delete tracker recurring_expenses"
  ON public.recurring_expenses
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = recurring_expenses.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

-- =============================================================================
-- 13. Update recurring_incomes RLS to use tracker membership
-- =============================================================================

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view own recurring_incomes" ON public.recurring_incomes;
DROP POLICY IF EXISTS "Users can create own recurring_incomes" ON public.recurring_incomes;
DROP POLICY IF EXISTS "Users can update own recurring_incomes" ON public.recurring_incomes;
DROP POLICY IF EXISTS "Users can delete own recurring_incomes" ON public.recurring_incomes;

-- New policies based on tracker membership
CREATE POLICY "Members can view tracker recurring_incomes"
  ON public.recurring_incomes
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = recurring_incomes.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Members can create tracker recurring_incomes"
  ON public.recurring_incomes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = recurring_incomes.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Members can update tracker recurring_incomes"
  ON public.recurring_incomes
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = recurring_incomes.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Members can delete tracker recurring_incomes"
  ON public.recurring_incomes
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = recurring_incomes.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

-- =============================================================================
-- 14. Create helper functions
-- =============================================================================

-- Function to get user's default tracker
CREATE OR REPLACE FUNCTION public.get_user_default_tracker(user_uuid uuid)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT t.id
  FROM public.trackers t
  JOIN public.tracker_memberships tm ON t.id = tm.tracker_id
  WHERE tm.user_id = user_uuid
  ORDER BY tm.joined_at ASC
  LIMIT 1;
$$;

-- Function to check if user is tracker owner
CREATE OR REPLACE FUNCTION public.is_tracker_owner(tracker_id bigint, user_uuid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tracker_memberships
    WHERE tracker_id = $1
    AND user_id = $2
    AND role = 'owner'
  );
$$;

-- Function to check if user is tracker member
CREATE OR REPLACE FUNCTION public.is_tracker_member(tracker_id bigint, user_uuid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tracker_memberships
    WHERE tracker_id = $1
    AND user_id = $2
  );
$$;

-- =============================================================================
-- 15. Grant permissions
-- =============================================================================

-- Grant usage on enum
GRANT USAGE ON TYPE public.tracker_role TO authenticated;

-- Grant table permissions
GRANT ALL ON public.trackers TO authenticated;
GRANT ALL ON public.tracker_memberships TO authenticated;
GRANT ALL ON public.tracker_invitations TO authenticated;

-- Grant sequence permissions
GRANT USAGE ON SEQUENCE public.trackers_id_seq TO authenticated;
GRANT USAGE ON SEQUENCE public.tracker_invitations_id_seq TO authenticated;
