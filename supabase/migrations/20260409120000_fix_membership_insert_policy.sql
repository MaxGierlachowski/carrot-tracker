-- Migration: Fix tracker_memberships INSERT policy for invitation acceptance
-- Created: 2026-04-09
--
-- Issue: When users accept an invitation, they need to insert themselves into
-- tracker_memberships, but the current INSERT policy only allows owners to create
-- memberships. This causes error 42501 (RLS violation).
--
-- Solution: Modify the INSERT policy to also allow users with valid pending
-- invitations to create their own membership.

-- =============================================================================
-- Fix tracker_memberships INSERT policy
-- =============================================================================

-- Drop the existing INSERT policy
DROP POLICY IF EXISTS "Owners can create memberships" ON public.tracker_memberships;

-- Create a new INSERT policy that allows:
-- 1. Owners to create memberships (existing behavior)
-- 2. Users with valid pending invitations to create their own membership
CREATE POLICY "Owners and invitees can create memberships"
  ON public.tracker_memberships
  FOR INSERT
  TO authenticated
  WITH CHECK (
    -- Option 1: User is an owner of the tracker
    is_tracker_owner_internal(tracker_id, (select auth.uid()))
    OR
    -- Option 2: User has a valid pending invitation for this tracker
    -- (allows invited users to accept invitations)
    EXISTS (
      SELECT 1 FROM public.tracker_invitations ti
      WHERE ti.tracker_id = tracker_memberships.tracker_id
      AND ti.invited_email = (select auth.email())
      AND ti.status = 'pending'
      AND ti.expires_at > now()
    )
  );
