# SUP-14: Wrong Entries Matched — Design Spec

## Problem

When a user uploads a bank statement CSV for a **specific new bank account** that has **no existing entries**, the transaction matcher still finds "matches" against existing expenses and incomes. This happens because the matcher queries **all** of the user's expenses and incomes across **all** bank accounts, instead of restricting the search to the selected account.

## Root Cause

`src/lib/transaction-matcher.ts` → `matchTransactions()` fetches expenses and incomes filtered only by:
- `user_id`
- `expense_date` / `income_date` within an extended date range

It never filters by `account_id`. The frontend (`BankStatementUpload.tsx`) already knows which account is selected, but it does not send that ID to the upload API. The upload API (`src/pages/api/statements/upload.ts`) does not read or forward an account identifier.

## Solution

Thread the selected `accountId` from the UI through the upload API into `matchTransactions`, and add an `account_id` filter to the Supabase queries for expenses and incomes.

## Files Changed

| File | Change |
|------|--------|
| `src/components/react/BankStatementUpload.tsx` | Append `accountId` to `FormData` in `handleFile` and `handleMappingContinue` |
| `src/pages/api/statements/upload.ts` | Read `accountId` from `formData`, pass it to `matchTransactions` |
| `src/lib/transaction-matcher.ts` | Accept optional `accountId` parameter; add `.eq("account_id", accountId)` to expenses/incomes queries when provided |

## Edge Cases

- **Null accountId** — If no account is selected (should not happen in UI because a default is pre-selected), the matcher falls back to the current behavior (no account filter) so existing flows without an account selection remain safe.
- **Account with no entries** — With the fix, queries for an empty account return empty arrays, so no false matches are produced.

## Verification

1. Create a new bank account with zero entries.
2. Upload a CSV that contains transactions.
3. The "Matched" tab should show **0 matches** (or only matches against entries explicitly created for that account).
4. All transactions should appear under "New Expenses" / "New Incomes".

## No DB Migration Required

`expenses` and `incomes` tables already have an `account_id` column (verified in `src/lib/database.types.ts` and existing API usage).
