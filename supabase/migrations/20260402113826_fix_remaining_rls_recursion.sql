-- Migration: Fix remaining RLS policies to prevent infinite recursion
-- Created: 2026-04-02
-- 
-- This migration fixes the remaining RLS policies that still use EXISTS subqueries
-- querying tracker_memberships, which causes infinite recursion.
-- 
-- Affected tables:
--   - trackers (SELECT, UPDATE, DELETE policies)
--   - tracker_invitations (all policies)

-- =============================================================================
-- Fix trackers table policies
-- =============================================================================

-- Drop existing policies that cause recursion
DROP POLICY IF EXISTS "Users can view own trackers" ON public.trackers;
DROP POLICY IF EXISTS "Owners can update trackers" ON public.trackers;
DROP POLICY IF EXISTS "Owners can delete trackers" ON public.trackers;

-- Recreate policies using helper functions
-- Users can view trackers they are members of
CREATE POLICY "Users can view own trackers"
  ON public.trackers
  FOR SELECT
  TO authenticated
  USING (
    is_tracker_member(trackers.id, (select auth.uid()))
  );

-- Only owners can update trackers
CREATE POLICY "Owners can update trackers"
  ON public.trackers
  FOR UPDATE
  TO authenticated
  USING (
    is_tracker_owner(trackers.id, (select auth.uid()))
  );

-- Only owners can delete trackers
CREATE POLICY "Owners can delete trackers"
  ON public.trackers
  FOR DELETE
  TO authenticated
  USING (
    is_tracker_owner(trackers.id, (select auth.uid()))
  );

-- Note: "Users can create trackers" policy is fine as-is since it doesn't
-- query tracker_memberships (it checks created_by_user_id directly)

-- =============================================================================
-- Fix tracker_invitations table policies
-- =============================================================================

-- Drop existing policies that cause recursion
DROP POLICY IF EXISTS "Owners can view invitations" ON public.tracker_invitations;
DROP POLICY IF EXISTS "Owners can create invitations" ON public.tracker_invitations;
DROP POLICY IF EXISTS "Users can update invitations" ON public.tracker_invitations;
DROP POLICY IF EXISTS "Owners can delete invitations" ON public.tracker_invitations;

-- Recreate policies using helper functions
-- Users can view invitations: invitees can see their own invitations, owners can see all for their trackers
CREATE POLICY "Owners can view invitations"
  ON public.tracker_invitations
  FOR SELECT
  TO authenticated
  USING (
    invited_email = (select auth.email())
    OR
    is_tracker_owner(tracker_invitations.tracker_id, (select auth.uid()))
  );

-- Only owners can create invitations
CREATE POLICY "Owners can create invitations"
  ON public.tracker_invitations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    is_tracker_owner(tracker_invitations.tracker_id, (select auth.uid()))
  );

-- Users can update invitations: invitees can accept/decline, owners can revoke
CREATE POLICY "Users can update invitations"
  ON public.tracker_invitations
  FOR UPDATE
  TO authenticated
  USING (
    invited_email = (select auth.email())
    OR
    is_tracker_owner(tracker_invitations.tracker_id, (select auth.uid()))
  );

-- Only owners can delete invitations
CREATE POLICY "Owners can delete invitations"
  ON public.tracker_invitations
  FOR DELETE
  TO authenticated
  USING (
    is_tracker_owner(tracker_invitations.tracker_id, (select auth.uid()))
  );
