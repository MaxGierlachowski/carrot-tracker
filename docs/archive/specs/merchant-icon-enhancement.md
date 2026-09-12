# Merchant Icon Enhancement - Technical Specification

## Overview

Auto-enhance expense and income entries with merchant icons and public information by integrating with a free logo API service.

## Current Data Flow Analysis

### Bank Statement Import Flow
1. User uploads CSV via `BankStatementUpload.tsx`
2. `POST /api/statements/upload` parses CSV using `csvParser.ts`
3. `matchTransactions()` matches against existing expenses/incomes
4. User selects transactions to add via `POST /api/statements/add-new`
5. Transactions stored in `expenses` or `incomes` table

### Current Data Model
- `expenses` table: `id`, `description`, `amount`, `category`, `expense_date`, etc.
- `incomes` table: similar structure
- **No merchant normalization or icon storage exists**

### Description Examples from Real Statements
- `AMZN MKTP US*Z23R1234 SEATTLE WA` (Amazon)
- `STARBUCKS #2847 NEW YORK NY` (Starbucks)
- `UBER *TRIP HELP.UBER.COM` (Uber)
- `SPOTIFY USA NEW YORK` (Spotify)

## API Research

### Recommended: Clearbit Logo API

**Endpoint:** `https://logo.clearbit.com/{domain}`

**Pros:**
- Free tier with unlimited requests
- No API key required for basic usage
- High-quality PNG logos
- Simple integration
- 512x512 max resolution

**Cons:**
- Requires domain name, not merchant name
- Rate limit: ~1000 requests/hour (unofficial)
- No SLA on free tier

**Alternative Endpoints:**
- Favicon fallback: `https://www.google.com/s2/favicons?domain={domain}&sz=128`
- DuckDuckGo: `https://icons.duckduckgo.com/ip3/{domain}.ico`

### Not Recommended

**Brandfetch:**
- Only 50 requests/month on free tier
- Requires API key
- Overkill for this use case

## Proposed Solution

### Architecture Overview

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  CSV Import     │────▶│  Merchant        │────▶│  Clearbit API   │
│  (existing)     │     │  Resolution      │     │  (external)     │
└─────────────────┘     └──────────────────┘     └─────────────────┘
                               │
                               ▼
                        ┌──────────────────┐
                        │  merchants       │
                        │  (cache table)   │
                        └──────────────────┘
```

### New Database Schema

#### 1. `merchants` Table (Global Cache)

```sql
create table public.merchants (
  id bigint generated always as identity primary key,
  
  -- Normalized merchant data
  name text not null,                    -- "Amazon"
  normalized_name text not null,         -- "amazon" (lowercase, for matching)
  domain text,                           -- "amazon.com"
  
  -- Icon URLs (cached)
  logo_url text,                         -- Clearbit logo URL
  favicon_url text,                      -- Fallback favicon URL
  
  -- Public info
  category text,                         -- "ecommerce", "food", etc.
  
  -- Metadata
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_verified_at timestamptz,          -- When logo was last confirmed valid
  
  -- Constraints
  constraint merchants_normalized_name_unique unique (normalized_name)
);

-- Index for fast lookup
CREATE INDEX merchants_normalized_name_idx ON public.merchants (normalized_name);
```

#### 2. `expenses` Table - Add Merchant Reference

```sql
-- Add nullable foreign key to merchants
ALTER TABLE public.expenses 
ADD COLUMN merchant_id bigint REFERENCES public.merchants(id);

CREATE INDEX expenses_merchant_id_idx ON public.expenses (merchant_id) 
WHERE merchant_id IS NOT NULL;
```

#### 3. `incomes` Table - Add Merchant Reference

```sql
-- Same structure as expenses
ALTER TABLE public.incomes 
ADD COLUMN merchant_id bigint REFERENCES public.merchants(id);

CREATE INDEX incomes_merchant_id_idx ON public.incomes (merchant_id) 
WHERE merchant_id IS NOT NULL;
```

### RLS Policies for `merchants` Table

```sql
-- Merchants table is globally readable (no user-specific data)
-- Only service role can insert/update

alter table public.merchants enable row level security;

-- Everyone can read merchants (public data)
create policy "Merchants are publicly readable"
  on public.merchants
  for select
  to authenticated
  using (true);

-- Only service role can modify (enforced at application level)
-- No INSERT/UPDATE/DELETE policies for authenticated users
```

### Merchant Name Resolution Logic

#### Pattern Matching Rules (Priority Order)

1. **Direct domain extraction** (highest confidence)
   - Pattern: `*.uber.com`, `*.amazon.com` in description
   - Extract: `uber.com`, `amazon.com`

2. **Known merchant patterns**
   ```javascript
   const KNOWN_PATTERNS = {
     'AMZN': 'amazon.com',
     'AMAZON': 'amazon.com',
     'UBER': 'uber.com',
     'SPOTIFY': 'spotify.com',
     'STARBUCKS': 'starbucks.com',
     'NETFLIX': 'netflix.com',
     'APPLE': 'apple.com',
     'GOOGLE': 'google.com',
     // ... more
   };
   ```

3. **First word matching**
   - Extract first alphabetic word from description
   - Normalize: lowercase, remove special chars
   - Try: `{word}.com`

4. **Fallback**: No match → merchant_id = null

### Implementation Phases

#### Phase 1: Database Migration (Priority: High)

**Task CAR-121**: Create merchants table and migrations
- Create `merchants` table with indexes
- Add `merchant_id` columns to `expenses` and `incomes`
- Create RLS policies
- Add `updated_at` trigger for merchants table

**Acceptance Criteria:**
- Migration runs successfully
- Database types regenerated
- RLS policies tested

#### Phase 2: Merchant Resolution Service (Priority: High)

**Task CAR-122**: Implement merchant resolution logic
- Create `src/lib/merchants/resolver.ts`
- Implement pattern matching for known merchants
- Create domain extraction utilities
- Add unit tests

**Key Functions:**
```typescript
// src/lib/merchants/resolver.ts
export function extractMerchantDomain(description: string): string | null;
export function normalizeMerchantName(description: string): string;
export function matchKnownMerchant(description: string): { name: string; domain: string } | null;
```

**Acceptance Criteria:**
- 80%+ accuracy on test statement descriptions
- Unit tests pass
- No external API calls in this phase

#### Phase 3: Clearbit Integration (Priority: High)

**Task CAR-123**: Implement logo fetching service
- Create `src/lib/merchants/logo-service.ts`
- Implement Clearbit API client
- Add fallback to favicon service
- Implement caching logic

**Key Functions:**
```typescript
// src/lib/merchants/logo-service.ts
export async function fetchMerchantLogo(domain: string): Promise<{
  logoUrl: string | null;
  faviconUrl: string | null;
}>;

export async function getOrCreateMerchant(
  description: string
): Promise<Merchant | null>;
```

**Acceptance Criteria:**
- Logo fetching works for common merchants
- Fallback mechanism functional
- Rate limiting respected (max 10 req/min)
- Failed requests don't block UI

#### Phase 4: Integration with Import Flow (Priority: Medium)

**Task CAR-124**: Wire merchant resolution to statement import
- Update `POST /api/statements/add-new` to resolve merchants
- Background/async processing to avoid blocking
- Add merchant resolution to existing expense/income records

**Acceptance Criteria:**
- New transactions get merchant icons automatically
- Import flow remains fast (< 2s for 50 transactions)
- Icons appear within 5 seconds of import

#### Phase 5: UI Components (Priority: Medium)

**Task CAR-125**: Display merchant icons in UI
- Create `MerchantIcon` component
- Update `ExpenseTable`, `IncomeTable` to show icons
- Add icons to `TransactionList` and `BankStatementUpload`

**Component Props:**
```typescript
interface MerchantIconProps {
  merchantId: number | null;
  fallbackText: string;
  size?: 'sm' | 'md' | 'lg';
}
```

**Acceptance Criteria:**
- Icons display in all transaction lists
- Graceful fallback when no icon
- Consistent sizing (24px default)
- Dark mode compatible

#### Phase 6: Backfill Script (Priority: Low)

**Task CAR-126**: Resolve merchants for existing transactions
- Create one-time script: `scripts/backfill-merchants.ts`
- Process existing expenses/incomes in batches
- Skip if merchant already resolved

**Acceptance Criteria:**
- Script runs without errors
- Processes 1000 records/minute
- Respects API rate limits
- Idempotent (safe to run multiple times)

### API Endpoints Required

#### `GET /api/merchants/resolve`
Resolve merchant from description (used by UI for preview)

```typescript
// Request
GET /api/merchants/resolve?description=AMZN%20MKTP

// Response
{
  data: {
    merchant: {
      id: 1,
      name: "Amazon",
      normalized_name: "amazon",
      domain: "amazon.com",
      logo_url: "https://logo.clearbit.com/amazon.com",
      favicon_url: "https://www.google.com/s2/favicons?domain=amazon.com&sz=128"
    } | null
  }
}
```

### Performance Considerations

1. **Caching Strategy**
   - Merchant table acts as permanent cache
   - Logo URLs stored, not fetched on every request
   - `last_verified_at` field for periodic re-checks

2. **Rate Limiting**
   - Clearbit: ~1000 req/hour (unofficial limit)
   - Implement in-memory rate limiter
   - Queue failed requests for retry

3. **Database Queries**
   - Index on `normalized_name` for O(1) lookup
   - Join with merchants table only when needed
   - Consider materialized view for frequent queries

4. **Image Loading**
   - Use Next.js Image component or equivalent
   - Implement lazy loading for icons
   - Fallback to text on image error

### Security Considerations

1. **Data Privacy**
   - Only send domain names to Clearbit, not full descriptions
   - No PII stored in merchants table

2. **RLS**
   - Merchants table is global cache (readable by all)
   - Only service role can modify
   - expenses/incomes RLS unchanged

3. **External API**
   - No API key required for Clearbit basic tier
   - Implement request timeout (5s)
   - Validate URLs before storing

### Testing Strategy

1. **Unit Tests**
   - Pattern matching logic
   - Domain extraction
   - Normalization functions

2. **Integration Tests**
   - Clearbit API responses
   - Database operations
   - End-to-end import flow

3. **Test Cases**
   ```javascript
   const testDescriptions = [
     { input: 'AMZN MKTP US*Z23R1234', expected: 'amazon.com' },
     { input: 'STARBUCKS #2847 NY', expected: 'starbucks.com' },
     { input: 'UBER *TRIP', expected: 'uber.com' },
     { input: 'Unknown Vendor', expected: null },
   ];
   ```

### Rollback Plan

If issues arise:
1. `merchant_id` columns are nullable - safe to leave as null
2. Remove merchant joins from queries
3. UI gracefully handles null merchant_id
4. Drop table migration reversible

## Open Questions

1. Should we allow users to manually correct merchant assignments?
2. Do we want to cache logo images locally (Blob storage) vs hot-linking?
3. Should merchants be tracker-specific or global?
4. How often should we re-verify logo URLs?

## Success Metrics

- 70%+ of imported transactions matched to merchants
- Logo fetch success rate > 90%
- Import flow latency increase < 500ms
- Zero PII leakage

## Appendix: Known Merchant Patterns

```javascript
const KNOWN_MERCHANT_PATTERNS = [
  { patterns: ['AMZN', 'AMAZON'], domain: 'amazon.com', name: 'Amazon' },
  { patterns: ['UBER'], domain: 'uber.com', name: 'Uber' },
  { patterns: ['STARBUCKS', 'SBUX'], domain: 'starbucks.com', name: 'Starbucks' },
  { patterns: ['SPOTIFY'], domain: 'spotify.com', name: 'Spotify' },
  { patterns: ['NETFLIX'], domain: 'netflix.com', name: 'Netflix' },
  { patterns: ['APPLE', 'APL*', 'ITUNES'], domain: 'apple.com', name: 'Apple' },
  { patterns: ['GOOGLE', 'GOOGLE*'], domain: 'google.com', name: 'Google' },
  { patterns: ['MICROSOFT', 'MSFT'], domain: 'microsoft.com', name: 'Microsoft' },
  { patterns: ['MCDONALD', 'MCDONALDS'], domain: 'mcdonalds.com', name: 'McDonald\'s' },
  { patterns: ['WALMART', 'WM SUPERCENTER'], domain: 'walmart.com', name: 'Walmart' },
  { patterns: ['TARGET'], domain: 'target.com', name: 'Target' },
  { patterns: ['COSTCO'], domain: 'costco.com', name: 'Costco' },
  { patterns: ['WHOLEFDS', 'WHOLE FOODS'], domain: 'wholefoodsmarket.com', name: 'Whole Foods' },
  { patterns: ['TRADER JOE', 'TRADERJOE'], domain: 'traderjoes.com', name: 'Trader Joe\'s' },
  { patterns: ['SHELL OIL', 'SHELL'], domain: 'shell.com', name: 'Shell' },
  { patterns: ['BP', 'BP PRODUCTS'], domain: 'bp.com', name: 'BP' },
  { patterns: ['CHEVRON'], domain: 'chevron.com', name: 'Chevron' },
  { patterns: ['LYFT'], domain: 'lyft.com', name: 'Lyft' },
  { patterns: ['DOORDASH', 'DASH'], domain: 'doordash.com', name: 'DoorDash' },
  { patterns: ['GRUBHUB'], domain: 'grubhub.com', name: 'Grubhub' },
  { patterns: ['INSTACART'], domain: 'instacart.com', name: 'Instacart' },
  { patterns: ['AIRBNB'], domain: 'airbnb.com', name: 'Airbnb' },
  { patterns: ['BOOKING.COM', 'BOOKINGCOM'], domain: 'booking.com', name: 'Booking.com' },
  { patterns: ['EXPEDIA'], domain: 'expedia.com', name: 'Expedia' },
  { patterns: ['DELTA', 'DELTA AIR'], domain: 'delta.com', name: 'Delta Air Lines' },
  { patterns: ['UNITED', 'UNITED AIR'], domain: 'united.com', name: 'United Airlines' },
  { patterns: ['AMERICAN AIR', 'AMERICAN AIRLINES'], domain: 'aa.com', name: 'American Airlines' },
  { patterns: ['SOUTHWEST', 'SWA'], domain: 'southwest.com', name: 'Southwest Airlines' },
];
```
