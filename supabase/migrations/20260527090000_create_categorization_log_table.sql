-- Migration: create_categorization_log_table
-- Description: Create categorization_log table to audit AI batch categorization results
-- Used by: AI batch categorization service to persist per-transaction categorization results

-- =============================================================================
-- 1. Create categorization_log table
-- =============================================================================

create table public.categorization_log (
  id bigint generated always as identity primary key,
  tracker_id bigint not null references public.trackers(id) on delete cascade,
  transaction_type text not null check (transaction_type in ('expense', 'income')),
  transaction_id bigint not null,
  ai_category text not null,
  ai_confidence real not null check (ai_confidence >= 0 and ai_confidence <= 1),
  ai_reason text,
  ai_merchant_suggestion text,
  ai_model text not null,
  user_corrected_category text,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.categorization_log is 'Audit log for AI batch categorization results. One row per categorized transaction.';
comment on column public.categorization_log.transaction_type is 'Transaction type: expense or income';
comment on column public.categorization_log.transaction_id is 'ID of the categorized transaction (references expenses.id or incomes.id)';
comment on column public.categorization_log.ai_category is 'Category suggested by the AI model';
comment on column public.categorization_log.ai_confidence is 'Confidence score from the AI model, 0.0 to 1.0';
comment on column public.categorization_log.ai_reason is 'Explanation from the AI model for this categorization';
comment on column public.categorization_log.ai_merchant_suggestion is 'Merchant name extracted or suggested by the AI model';
comment on column public.categorization_log.ai_model is 'AI model identifier that produced this result';
comment on column public.categorization_log.user_corrected_category is 'User-overridden category if the AI suggestion was rejected';

-- Unique constraint to prevent duplicate entries per transaction
alter table public.categorization_log
  add constraint categorization_log_transaction_unique unique (tracker_id, transaction_type, transaction_id);

-- Indexes for common queries
create index categorization_log_tracker_id_idx on public.categorization_log (tracker_id);
create index categorization_log_user_id_idx on public.categorization_log (user_id);
create index categorization_log_created_at_idx on public.categorization_log (created_at desc);

-- =============================================================================
-- 2. Enable Row Level Security (RLS)
-- =============================================================================

alter table public.categorization_log enable row level security;

-- =============================================================================
-- 3. Create RLS Policies
-- =============================================================================

-- Users can view categorization logs for trackers they are members of
CREATE POLICY "Members can view categorization logs"
  ON public.categorization_log
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = categorization_log.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

-- Authenticated users can insert categorization logs (used by the AI service server-side)
CREATE POLICY "Members can insert categorization logs"
  ON public.categorization_log
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = categorization_log.tracker_id
      AND tm.user_id = (select auth.uid())
    )
    AND (select auth.uid()) = user_id
  );

-- Authenticated users can update their own categorization logs (for user corrections)
CREATE POLICY "Members can update categorization logs"
  ON public.categorization_log
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tracker_memberships tm
      WHERE tm.tracker_id = categorization_log.tracker_id
      AND tm.user_id = (select auth.uid())
    )
  );

-- =============================================================================
-- 4. Grant permissions
-- =============================================================================

GRANT ALL ON public.categorization_log TO authenticated;
GRANT USAGE ON SEQUENCE public.categorization_log_id_seq TO authenticated;
