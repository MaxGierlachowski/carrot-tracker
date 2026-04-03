-- Migration: Fix tracker_memberships RLS recursion completely
-- Created: 2026-04-03
--
-- This migration fixes the infinite recursion in tracker_memberships RLS policies.
-- The issue: When a policy on tracker_memberships queries tracker_memberships,
-- it creates infinite recursion because the subquery also goes through RLS.
--
-- Solution:
-- 1. SELECT: Users can view their own memberships directly (no recursion)
-- 2. INSERT/UPDATE/DELETE: Use SECURITY DEFINER helper functions that bypass RLS
--
-- The key insight: The helper functions must be SECURITY DEFINER so they bypass
-- RLS entirely when checking ownership, avoiding the recursive check.

-- =============================================================================
-- 1. Create helper functions (SECURITY DEFINER to bypass RLS)
-- =============================================================================

-- Function to check if user is a member of a tracker (bypasses RLS via SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.is_tracker_member_internal(tracker_id bigint, user_uuid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tracker_memberships
    WHERE tracker_id = $1
    AND user_id = $2
  );
$$;

-- Function to check if user is owner of a tracker (bypasses RLS via SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.is_tracker_owner_internal(tracker_id bigint, user_uuid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tracker_memberships
    WHERE tracker_id = $1
    AND user_id = $2
    AND role = 'owner'
  );
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.is_tracker_member_internal(bigint, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_tracker_owner_internal(bigint, uuid) TO authenticated;

-- =============================================================================
-- 2. Fix tracker_memberships table policies
-- =============================================================================

-- Drop all existing policies on tracker_memberships
DROP POLICY IF EXISTS "Users can view tracker memberships" ON public.tracker_memberships;
DROP POLICY IF EXISTS "Owners can create memberships" ON public.tracker_memberships;
DROP POLICY IF EXISTS "Owners can update memberships" ON public.tracker_memberships;
DROP POLICY IF EXISTS "Owners can delete memberships" ON public.tracker_memberships;

-- SELECT policy: Users can view their OWN memberships (direct check, no recursion)
-- This avoids querying tracker_memberships from within tracker_memberships policy
CREATE POLICY "Users can view own memberships"
  ON public.tracker_memberships
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

-- INSERT policy: Use SECURITY DEFINER function to check ownership
-- The function bypasses RLS, so no recursion occurs
CREATE POLICY "Owners can create memberships"
  ON public.tracker_memberships
  FOR INSERT
  TO authenticated
  WITH CHECK (
    is_tracker_owner_internal(tracker_id, (select auth.uid()))
  );

-- UPDATE policy: Use SECURITY DEFINER function to check ownership
-- Users can update their own role? No, only owners can update memberships
-- So we check if the current user is an owner of the tracker
CREATE POLICY "Owners can update memberships"
  ON public.tracker_memberships
  FOR UPDATE
  TO authenticated
  USING (
    is_tracker_owner_internal(tracker_id, (select auth.uid()))
  );

-- DELETE policy: Use SECURITY DEFINER function to check ownership
CREATE POLICY "Owners can delete memberships"
  ON public.tracker_memberships
  FOR DELETE
  TO authenticated
  USING (
    is_tracker_owner_internal(tracker_id, (select auth.uid()))
  );

-- =============================================================================
-- 3. Fix trackers table policies (use internal functions)
-- =============================================================================

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view own trackers" ON public.trackers;
DROP POLICY IF EXISTS "Owners can update trackers" ON public.trackers;
DROP POLICY IF EXISTS "Owners can delete trackers" ON public.trackers;

-- SELECT policy: Use internal function (bypasses RLS)
CREATE POLICY "Users can view own trackers"
  ON public.trackers
  FOR SELECT
  TO authenticated
  USING (
    is_tracker_member_internal(id, (select auth.uid()))
  );

-- UPDATE policy: Use internal function (bypasses RLS)
CREATE POLICY "Owners can update trackers"
  ON public.trackers
  FOR UPDATE
  TO authenticated
  USING (
    is_tracker_owner_internal(id, (select auth.uid()))
  );

-- DELETE policy: Use internal function (bypasses RLS)
CREATE POLICY "Owners can delete trackers"
  ON public.trackers
  FOR DELETE
  TO authenticated
  USING (
    is_tracker_owner_internal(id, (select auth.uid()))
  );

-- =============================================================================
-- 4. Fix accounts table policies (use internal functions)
-- =============================================================================

-- Drop existing policies
DROP POLICY IF EXISTS "Members can view tracker accounts" ON public.accounts;
DROP POLICY IF EXISTS "Members can create tracker accounts" ON public.accounts;
DROP POLICY IF EXISTS "Members can update tracker accounts" ON public.accounts;
DROP POLICY IF EXISTS "Owners can delete tracker accounts" ON public.accounts;

-- SELECT policy
CREATE POLICY "Members can view tracker accounts"
  ON public.accounts
  FOR SELECT
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- INSERT policy
CREATE POLICY "Members can create tracker accounts"
  ON public.accounts
  FOR INSERT
  TO authenticated
  WITH CHECK (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- UPDATE policy
CREATE POLICY "Members can update tracker accounts"
  ON public.accounts
  FOR UPDATE
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- DELETE policy
CREATE POLICY "Owners can delete tracker accounts"
  ON public.accounts
  FOR DELETE
  TO authenticated
  USING (
    is_tracker_owner_internal(tracker_id, (select auth.uid()))
  );

-- =============================================================================
-- 5. Fix expenses table policies (use internal functions)
-- =============================================================================

-- Drop existing policies
DROP POLICY IF EXISTS "Members can view tracker expenses" ON public.expenses;
DROP POLICY IF EXISTS "Members can create tracker expenses" ON public.expenses;
DROP POLICY IF EXISTS "Members can update tracker expenses" ON public.expenses;
DROP POLICY IF EXISTS "Members can delete tracker expenses" ON public.expenses;

-- SELECT policy
CREATE POLICY "Members can view tracker expenses"
  ON public.expenses
  FOR SELECT
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- INSERT policy
CREATE POLICY "Members can create tracker expenses"
  ON public.expenses
  FOR INSERT
  TO authenticated
  WITH CHECK (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- UPDATE policy
CREATE POLICY "Members can update tracker expenses"
  ON public.expenses
  FOR UPDATE
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- DELETE policy
CREATE POLICY "Members can delete tracker expenses"
  ON public.expenses
  FOR DELETE
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- =============================================================================
-- 6. Fix incomes table policies (use internal functions)
-- =============================================================================

-- Drop existing policies
DROP POLICY IF EXISTS "Members can view tracker incomes" ON public.incomes;
DROP POLICY IF EXISTS "Members can create tracker incomes" ON public.incomes;
DROP POLICY IF EXISTS "Members can update tracker incomes" ON public.incomes;
DROP POLICY IF EXISTS "Members can delete tracker incomes" ON public.incomes;

-- SELECT policy
CREATE POLICY "Members can view tracker incomes"
  ON public.incomes
  FOR SELECT
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- INSERT policy
CREATE POLICY "Members can create tracker incomes"
  ON public.incomes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- UPDATE policy
CREATE POLICY "Members can update tracker incomes"
  ON public.incomes
  FOR UPDATE
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- DELETE policy
CREATE POLICY "Members can delete tracker incomes"
  ON public.incomes
  FOR DELETE
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- =============================================================================
-- 7. Fix recurring_expenses table policies (use internal functions)
-- =============================================================================

-- Drop existing policies
DROP POLICY IF EXISTS "Members can view tracker recurring_expenses" ON public.recurring_expenses;
DROP POLICY IF EXISTS "Members can create tracker recurring_expenses" ON public.recurring_expenses;
DROP POLICY IF EXISTS "Members can update tracker recurring_expenses" ON public.recurring_expenses;
DROP POLICY IF EXISTS "Members can delete tracker recurring_expenses" ON public.recurring_expenses;

-- SELECT policy
CREATE POLICY "Members can view tracker recurring_expenses"
  ON public.recurring_expenses
  FOR SELECT
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- INSERT policy
CREATE POLICY "Members can create tracker recurring_expenses"
  ON public.recurring_expenses
  FOR INSERT
  TO authenticated
  WITH CHECK (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- UPDATE policy
CREATE POLICY "Members can update tracker recurring_expenses"
  ON public.recurring_expenses
  FOR UPDATE
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- DELETE policy
CREATE POLICY "Members can delete tracker recurring_expenses"
  ON public.recurring_expenses
  FOR DELETE
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- =============================================================================
-- 8. Fix recurring_incomes table policies (use internal functions)
-- =============================================================================

-- Drop existing policies
DROP POLICY IF EXISTS "Members can view tracker recurring_incomes" ON public.recurring_incomes;
DROP POLICY IF EXISTS "Members can create tracker recurring_incomes" ON public.recurring_incomes;
DROP POLICY IF EXISTS "Members can update tracker recurring_incomes" ON public.recurring_incomes;
DROP POLICY IF EXISTS "Members can delete tracker recurring_incomes" ON public.recurring_incomes;

-- SELECT policy
CREATE POLICY "Members can view tracker recurring_incomes"
  ON public.recurring_incomes
  FOR SELECT
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- INSERT policy
CREATE POLICY "Members can create tracker recurring_incomes"
  ON public.recurring_incomes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- UPDATE policy
CREATE POLICY "Members can update tracker recurring_incomes"
  ON public.recurring_incomes
  FOR UPDATE
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- DELETE policy
CREATE POLICY "Members can delete tracker recurring_incomes"
  ON public.recurring_incomes
  FOR DELETE
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- =============================================================================
-- 9. Fix tracker_invitations table policies (use internal functions)
-- =============================================================================

-- Drop existing policies
DROP POLICY IF EXISTS "Owners can view invitations" ON public.tracker_invitations;
DROP POLICY IF EXISTS "Owners can create invitations" ON public.tracker_invitations;
DROP POLICY IF EXISTS "Users can update invitations" ON public.tracker_invitations;
DROP POLICY IF EXISTS "Owners can delete invitations" ON public.tracker_invitations;

-- SELECT policy: Invitees can see their own invitations, owners can see all
CREATE POLICY "Owners can view invitations"
  ON public.tracker_invitations
  FOR SELECT
  TO authenticated
  USING (
    invited_email = (select auth.email())
    OR
    is_tracker_owner_internal(tracker_id, (select auth.uid()))
  );

-- INSERT policy: Only owners can create invitations
CREATE POLICY "Owners can create invitations"
  ON public.tracker_invitations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    is_tracker_owner_internal(tracker_id, (select auth.uid()))
  );

-- UPDATE policy: Invitees can accept/decline, owners can update
CREATE POLICY "Users can update invitations"
  ON public.tracker_invitations
  FOR UPDATE
  TO authenticated
  USING (
    invited_email = (select auth.email())
    OR
    is_tracker_owner_internal(tracker_id, (select auth.uid()))
  );

-- DELETE policy: Only owners can delete invitations
CREATE POLICY "Owners can delete invitations"
  ON public.tracker_invitations
  FOR DELETE
  TO authenticated
  USING (
    is_tracker_owner_internal(tracker_id, (select auth.uid()))
  );
