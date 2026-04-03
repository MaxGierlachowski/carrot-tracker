-- Migration: Fix recurring tables RLS policies
-- Created: 2026-04-03
--
-- The recurring_expenses and recurring_incomes tables were migrated to use
-- tracker_id in the multi_user_tracker_schema migration, but their RLS policies
-- still check user_id instead of tracker membership.
--
-- This migration updates the RLS policies to use the tracker membership model.

-- =============================================================================
-- 1. Fix recurring_expenses table policies
-- =============================================================================

-- Drop existing user_id-based policies
DROP POLICY IF EXISTS "Users can view own recurring expenses" ON public.recurring_expenses;
DROP POLICY IF EXISTS "Users can create own recurring expenses" ON public.recurring_expenses;
DROP POLICY IF EXISTS "Users can update own recurring expenses" ON public.recurring_expenses;
DROP POLICY IF EXISTS "Users can delete own recurring expenses" ON public.recurring_expenses;

-- Drop any tracker-based policies that might exist
DROP POLICY IF EXISTS "Members can view tracker recurring_expenses" ON public.recurring_expenses;
DROP POLICY IF EXISTS "Members can create tracker recurring_expenses" ON public.recurring_expenses;
DROP POLICY IF EXISTS "Members can update tracker recurring_expenses" ON public.recurring_expenses;
DROP POLICY IF EXISTS "Members can delete tracker recurring_expenses" ON public.recurring_expenses;

-- Create new tracker-based policies using the internal helper functions
CREATE POLICY "Members can view tracker recurring_expenses"
  ON public.recurring_expenses
  FOR SELECT
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

CREATE POLICY "Members can create tracker recurring_expenses"
  ON public.recurring_expenses
  FOR INSERT
  TO authenticated
  WITH CHECK (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

CREATE POLICY "Members can update tracker recurring_expenses"
  ON public.recurring_expenses
  FOR UPDATE
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

CREATE POLICY "Members can delete tracker recurring_expenses"
  ON public.recurring_expenses
  FOR DELETE
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

-- =============================================================================
-- 2. Fix recurring_incomes table policies
-- =============================================================================

-- Drop existing user_id-based policies
DROP POLICY IF EXISTS "Users can view own recurring incomes" ON public.recurring_incomes;
DROP POLICY IF EXISTS "Users can create own recurring incomes" ON public.recurring_incomes;
DROP POLICY IF EXISTS "Users can update own recurring incomes" ON public.recurring_incomes;
DROP POLICY IF EXISTS "Users can delete own recurring incomes" ON public.recurring_incomes;

-- Drop any tracker-based policies that might exist
DROP POLICY IF EXISTS "Members can view tracker recurring_incomes" ON public.recurring_incomes;
DROP POLICY IF EXISTS "Members can create tracker recurring_incomes" ON public.recurring_incomes;
DROP POLICY IF EXISTS "Members can update tracker recurring_incomes" ON public.recurring_incomes;
DROP POLICY IF EXISTS "Members can delete tracker recurring_incomes" ON public.recurring_incomes;

-- Create new tracker-based policies using the internal helper functions
CREATE POLICY "Members can view tracker recurring_incomes"
  ON public.recurring_incomes
  FOR SELECT
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

CREATE POLICY "Members can create tracker recurring_incomes"
  ON public.recurring_incomes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

CREATE POLICY "Members can update tracker recurring_incomes"
  ON public.recurring_incomes
  FOR UPDATE
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );

CREATE POLICY "Members can delete tracker recurring_incomes"
  ON public.recurring_incomes
  FOR DELETE
  TO authenticated
  USING (
    is_tracker_member_internal(tracker_id, (select auth.uid()))
  );
