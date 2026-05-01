-- Migration: create_merchants_table
-- Description: Create merchants table for storing merchant information and add merchant_id to expenses/incomes

-- =============================================================================
-- 1. Create merchants table
-- =============================================================================

create table public.merchants (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  domain text,
  logo_url text,
  description text,
  website_url text,
  category text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.merchants is 'Stores merchant information for transaction enrichment';

-- Index for faster lookups by name
create index merchants_name_idx on public.merchants (name);

-- Index for domain lookups
create index merchants_domain_idx on public.merchants (domain) where domain is not null;

-- =============================================================================
-- 2. Add merchant_id to transaction tables
-- =============================================================================

-- Add merchant_id column to expenses
alter table public.expenses 
  add column merchant_id uuid references public.merchants(id) on delete set null;

-- Add merchant_id column to incomes
alter table public.incomes 
  add column merchant_id uuid references public.merchants(id) on delete set null;

-- Create indexes for the new columns
 create index expenses_merchant_id_idx on public.expenses (merchant_id);
create index incomes_merchant_id_idx on public.incomes (merchant_id);

-- =============================================================================
-- 3. Create updated_at trigger for merchants
-- =============================================================================

create trigger merchants_updated_at
  before update on public.merchants
  for each row
  execute function public.handle_updated_at();

-- =============================================================================
-- 4. Enable Row Level Security (RLS) on merchants
-- =============================================================================

alter table public.merchants enable row level security;

-- All authenticated users can view merchants (shared merchant database)
CREATE POLICY "Anyone can view merchants"
  ON public.merchants
  FOR SELECT
  TO authenticated
  USING (true);

-- Only authenticated users can create merchants
CREATE POLICY "Authenticated users can create merchants"
  ON public.merchants
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Only authenticated users can update merchants
CREATE POLICY "Authenticated users can update merchants"
  ON public.merchants
  FOR UPDATE
  TO authenticated
  USING (true);

-- Only authenticated users can delete merchants
CREATE POLICY "Authenticated users can delete merchants"
  ON public.merchants
  FOR DELETE
  TO authenticated
  USING (true);

-- =============================================================================
-- 5. Grant permissions
-- =============================================================================

GRANT ALL ON public.merchants TO authenticated;
