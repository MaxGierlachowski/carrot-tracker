-- Migration: create_tracker_settings_table
-- Description: Create tracker_settings table for per-tracker configuration (AI toggle, model override, etc.)
-- Used by: Tracker settings UI and AI batch categorization service

-- =============================================================================
-- 1. Create tracker_settings table
-- =============================================================================

create table public.tracker_settings (
  id bigint generated always as identity primary key,
  tracker_id bigint not null references public.trackers(id) on delete cascade,
  ai_enabled boolean not null default false,
  ai_model text,
  ai_custom_prompt text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint tracker_settings_tracker_id_unique unique (tracker_id)
);

comment on table public.tracker_settings is 'Per-tracker settings and configuration. One row per tracker.';
comment on column public.tracker_settings.ai_enabled is 'Whether AI-powered batch categorization is enabled for this tracker';
comment on column public.tracker_settings.ai_model is 'Per-tracker AI model override (defaults to LITELLM_MODEL env var)';
comment on column public.tracker_settings.ai_custom_prompt is 'Per-tracker custom prompt override appended to the system prompt';

-- =============================================================================
-- 2. Create updated_at trigger
-- =============================================================================

create trigger tracker_settings_updated_at
  before update on public.tracker_settings
  for each row
  execute function public.handle_updated_at();

-- =============================================================================
-- 3. Enable Row Level Security (RLS)
-- =============================================================================

alter table public.tracker_settings enable row level security;

-- =============================================================================
-- 4. Create RLS Policies
-- =============================================================================

-- Users can view settings for trackers they are members of
CREATE POLICY "Members can view tracker settings"
  ON public.tracker_settings
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = tracker_settings.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

-- Owners can create settings for trackers they own
CREATE POLICY "Owners can create tracker settings"
  ON public.tracker_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = tracker_settings.tracker_id
      AND tm.user_id = (select auth.uid())
      AND tm.role = 'owner'
    )
  );

-- Owners can update settings for trackers they own
CREATE POLICY "Owners can update tracker settings"
  ON public.tracker_settings
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = tracker_settings.tracker_id
      AND tm.user_id = (select auth.uid())
      AND tm.role = 'owner'
    )
  );

-- Owners can delete settings (e.g., reset to defaults by deleting the row)
CREATE POLICY "Owners can delete tracker settings"
  ON public.tracker_settings
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = tracker_settings.tracker_id
      AND tm.user_id = (select auth.uid())
      AND tm.role = 'owner'
    )
  );

-- =============================================================================
-- 5. Grant permissions
-- =============================================================================

GRANT ALL ON public.tracker_settings TO authenticated;
GRANT USAGE ON SEQUENCE public.tracker_settings_id_seq TO authenticated;
