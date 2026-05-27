-- Migration: add_ai_connection_columns
-- Description: Add ai_base_url and ai_api_key columns to tracker_settings for per-tracker LiteLLM configuration

alter table public.tracker_settings
  add column if not exists ai_base_url text;

alter table public.tracker_settings
  add column if not exists ai_api_key text;

comment on column public.tracker_settings.ai_base_url is 'Per-tracker LiteLLM base URL override (defaults to LITELLM_BASE_URL env var)';
comment on column public.tracker_settings.ai_api_key is 'Per-tracker LiteLLM API key override (defaults to LITELLM_API_KEY env var)';
