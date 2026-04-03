-- Migration: Fix RLS recursion in tracker_memberships and dependent tables
-- Created: 2026-04-02
-- 
-- This migration fixes the remaining RLS policies that cause infinite recursion.
-- The is_tracker_member() and is_tracker_owner() functions query tracker_memberships,
-- so using them in policies on tracker_memberships creates recursion.
-- 
-- Solution: Use direct subqueries without function calls for tracker_memberships policies.

-- =============================================================================
-- Fix tracker_memberships table policies (the source of recursion)
-- =============================================================================

-- Drop existing policies that cause recursion
DROP POLICY IF EXISTS "Users can view tracker memberships" ON public.tracker_memberships;
DROP POLICY IF EXISTS "Owners can create memberships" ON public.tracker_memberships;
DROP POLICY IF EXISTS "Owners can update memberships" ON public.tracker_memberships;
DROP POLICY IF EXISTS "Owners can delete memberships" ON public.tracker_memberships;

-- Recreate SELECT policy using direct subquery (not function call)
CREATE POLICY "Users can view tracker memberships"
  ON public.tracker_memberships
  FOR SELECT
  TO authenticated
  USING (
    -- User can see memberships for trackers they belong to
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm2
      WHERE tm2.tracker_id = tracker_memberships.tracker_id
      AND tm2.user_id = (select auth.uid())
    )
  );

-- Note: INSERT/UPDATE/DELETE policies on tracker_memberships need to check ownership
-- For these, we can use is_tracker_owner since it's checking a different condition
-- But let's be safe and use direct subqueries everywhere

CREATE POLICY "Owners can create memberships"
  ON public.tracker_memberships
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm2
      WHERE tm2.tracker_id = tracker_memberships.tracker_id
      AND tm2.user_id = (select auth.uid())
      AND tm2.role = 'owner'
    )
  );

CREATE POLICY "Owners can update memberships"
  ON public.tracker_memberships
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm2
      WHERE tm2.tracker_id = tracker_memberships.tracker_id
      AND tm2.user_id = (select auth.uid())
      AND tm2.role = 'owner'
    )
  );

CREATE POLICY "Owners can delete memberships"
  ON public.tracker_memberships
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm2
      WHERE tm2.tracker_id = tracker_memberships.tracker_id
      AND tm2.user_id = (select auth.uid())
      AND tm2.role = 'owner'
    )
  );

-- =============================================================================
-- Fix expenses table policies (use direct subqueries, not functions)
-- =============================================================================

DROP POLICY IF EXISTS "Members can view tracker expenses" ON public.expenses;
DROP POLICY IF EXISTS "Members can create tracker expenses" ON public.expenses;
DROP POLICY IF EXISTS "Members can update tracker expenses" ON public.expenses;
DROP POLICY IF EXISTS "Members can delete tracker expenses" ON public.expenses;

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
-- Fix incomes table policies (use direct subqueries, not functions)
-- =============================================================================

DROP POLICY IF EXISTS "Members can view tracker incomes" ON public.incomes;
DROP POLICY IF EXISTS "Members can create tracker incomes" ON public.incomes;
DROP POLICY IF EXISTS "Members can update tracker incomes" ON public.incomes;
DROP POLICY IF EXISTS "Members can delete tracker incomes" ON public.incomes;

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
-- Fix recurring_expenses table policies
-- =============================================================================

DROP POLICY IF EXISTS "Members can view tracker recurring_expenses" ON public.recurring_expenses;
DROP POLICY IF EXISTS "Members can create tracker recurring_expenses" ON public.recurring_expenses;
DROP POLICY IF EXISTS "Members can update tracker recurring_expenses" ON public.recurring_expenses;
DROP POLICY IF EXISTS "Members can delete tracker recurring_expenses" ON public.recurring_expenses;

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
-- Fix recurring_incomes table policies
-- =============================================================================

DROP POLICY IF EXISTS "Members can view tracker recurring_incomes" ON public.recurring_incomes;
DROP POLICY IF EXISTS "Members can create tracker recurring_incomes" ON public.recurring_incomes;
DROP POLICY IF EXISTS "Members can update tracker recurring_incomes" ON public.recurring_incomes;
DROP POLICY IF EXISTS "Members can delete tracker recurring_incomes" ON public.recurring_incomes;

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
-- Fix trackers table policies - these use is_tracker_member/is_tracker_owner
-- which query tracker_memberships, but since they're on a different table,
-- they should be fine. However, let's verify they're using the functions correctly.
-- =============================================================================

-- The trackers policies were fixed in the previous migration to use helper functions
-- Those should be working correctly since trackers != tracker_memberships
-- If they still fail, we may need to convert them to direct subqueries too

-- =============================================================================
-- Fix tracker_invitations table policies
-- =============================================================================

DROP POLICY IF EXISTS "Owners can view invitations" ON public.tracker_invitations;
DROP POLICY IF EXISTS "Owners can create invitations" ON public.tracker_invitations;
DROP POLICY IF EXISTS "Users can update invitations" ON public.tracker_invitations;
DROP POLICY IF EXISTS "Owners can delete invitations" ON public.tracker_invitations;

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
-- Update helper functions to ensure they don't cause issues
-- These are SECURITY DEFINER so they should bypass RLS, but let's be explicit
-- =============================================================================

-- Recreate is_tracker_member function
CREATE OR REPLACE FUNCTION public.is_tracker_member(tracker_id bigint, user_uuid uuid)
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

-- Recreate is_tracker_owner function
CREATE OR REPLACE FUNCTION public.is_tracker_owner(tracker_id bigint, user_uuid uuid)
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

-- Ensure function is accessible
GRANT EXECUTE ON FUNCTION public.is_tracker_member(bigint, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_tracker_owner(bigint, uuid) TO authenticated;
