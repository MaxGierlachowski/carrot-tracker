# Bank Statement Upload Feature

## Overview
The bank statement upload feature allows users to upload CSV files from their bank and automatically match transactions against existing expenses or add new ones.

## How to Test

### 1. Apply Database Migration

First, you need to add the `reconciled` column to your Supabase database:

**Option A: Using Supabase Dashboard**
1. Go to your Supabase project dashboard
2. Navigate to SQL Editor
3. Run the migration from `supabase/migrations/20240328150000_add_reconciled_column.sql`

**Option B: Using Supabase CLI**
```bash
supabase migration up
```

**Option C: Manual SQL**
```sql
ALTER TABLE expenses 
ADD COLUMN IF NOT EXISTS reconciled BOOLEAN DEFAULT FALSE;
```

### 2. Start the Development Server

```bash
npm run dev
```

### 3. Test the Feature

1. Navigate to `/dashboard/upload-statement`
2. Upload the test file `test-statement.csv` (or your own bank CSV)
3. If column mapping is detected automatically, you'll see the review screen
4. If not, you'll see the column mapping UI - select which columns correspond to Date, Description, and Amount
5. Review matched transactions (existing expenses that match)
6. Review new transactions (not found in your expense list)
7. Select which transactions to import
8. Click "Import X Transactions"

## CSV Format Support

The system auto-detects the following formats:

### Single Amount Column
```csv
Date,Description,Amount
2024-03-15,Grocery Store,-125.50
2024-03-16,Starbucks,-5.67
```

### Separate Debit/Credit Columns
```csv
Date,Description,Debit,Credit
2024-03-15,Grocery Store,125.50,
2024-03-16,Paycheck,,2000.00
```

### Date Formats
- ISO: `YYYY-MM-DD` (e.g., 2024-03-15)
- US: `MM/DD/YYYY` (e.g., 03/15/2024)
- EU: `DD.MM.YYYY` (e.g., 15.03.2024)
- Short year: `MM/DD/YY` (e.g., 03/15/24)

## How Matching Works

The system matches CSV transactions to existing expenses using:

1. **Amount** (40% weight) - Exact match is best, within 5% is good
2. **Date** (30% weight) - Same day is best, within 3 days is acceptable
3. **Description** (30% weight) - Uses text similarity (Levenshtein distance)

Confidence score >= 70% = "Matched"
Confidence score < 70% = "New"

## Features

- ✅ Drag-and-drop CSV upload
- ✅ Auto-detection of column mapping
- ✅ Manual column mapping override
- ✅ Preview first 3 rows before processing
- ✅ Match against existing expenses
- ✅ Suggest categories for new transactions
- ✅ Selective import (checkboxes)
- ✅ Option to update amounts when bank differs
- ✅ Mark expenses as "reconciled"
- ✅ Positive amounts (income/transfers) are filtered out

## API Endpoints

- `POST /api/statements/upload` - Parse CSV and match transactions
- `POST /api/statements/accept-matches` - Reconcile matched expenses
- `POST /api/statements/add-new` - Create new expenses

## File Structure

```
src/
  lib/
    parsers/
      types.ts          - Type definitions
      csvParser.ts      - CSV parsing logic
    transaction-matcher.ts - Matching algorithm
  components/react/
    ColumnMapping.tsx   - Column mapping UI
    BankStatementUpload.tsx - Main upload component
  pages/api/statements/
    upload.ts           - Upload endpoint
    accept-matches.ts   - Accept matches endpoint
    add-new.ts          - Add new expenses endpoint
```

## Known Limitations

- Only CSV format is supported (PDF and images coming in Phase 2)
- Income/transfers (positive amounts) are currently ignored
- Maximum file size: 5MB
- No duplicate detection across multiple uploads yet
