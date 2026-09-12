# SUP-14: Wrong Entries Matched — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the bank-statement CSV matcher so it only matches against expenses and incomes belonging to the selected bank account.

**Architecture:** Pass `accountId` from the React upload component through the Astro API route into the `matchTransactions` utility, then add an optional `account_id` equality filter to the Supabase queries inside `matchTransactions`.

**Tech Stack:** Astro 5, React 19, TypeScript, Supabase.

---

## File Map

- `src/components/react/BankStatementUpload.tsx` — UI component that selects an account and uploads the CSV.
- `src/pages/api/statements/upload.ts` — API route that receives the file, parses it, and calls the matcher.
- `src/lib/transaction-matcher.ts` — Core matching logic that queries existing expenses/incomes.

---

### Task 1: Thread accountId through the frontend upload calls

**Files:**
- Modify: `src/components/react/BankStatementUpload.tsx`

- [ ] **Step 1: Add accountId to initial upload FormData**

  In `handleFile`, after `formData.append("file", file)`, add:

  ```typescript
  if (selectedAccountId) {
    formData.append("accountId", selectedAccountId);
  }
  ```

- [ ] **Step 2: Add accountId to mapping-continue upload FormData**

  In `handleMappingContinue`, after `formData.append("columnMapping", ...)`, add the same block:

  ```typescript
  if (selectedAccountId) {
    formData.append("accountId", selectedAccountId);
  }
  ```

- [ ] **Step 3: Verify no TypeScript errors**

  Run: `npx astro check`
  Expected: No new errors in `BankStatementUpload.tsx`.

---

### Task 2: Accept and forward accountId in the upload API

**Files:**
- Modify: `src/pages/api/statements/upload.ts`

- [ ] **Step 1: Read accountId from formData**

  After parsing `columnMapping`, read:

  ```typescript
  const accountIdParam = formData.get("accountId") as string | undefined;
  const accountId = accountIdParam ? parseInt(accountIdParam, 10) : undefined;
  ```

- [ ] **Step 2: Pass accountId into matchTransactions**

  Change the call from:

  ```typescript
  const matchResult = await matchTransactions(
    supabase,
    user.id,
    parsedDocument.transactions,
  );
  ```

  to:

  ```typescript
  const matchResult = await matchTransactions(
    supabase,
    user.id,
    parsedDocument.transactions,
    accountId,
  );
  ```

- [ ] **Step 3: Verify no TypeScript errors**

  Run: `npx astro check`
  Expected: No new errors in `upload.ts`.

---

### Task 3: Filter matcher queries by accountId

**Files:**
- Modify: `src/lib/transaction-matcher.ts`

- [ ] **Step 1: Update matchTransactions signature**

  Add an optional fourth parameter:

  ```typescript
  export async function matchTransactions(
    supabase: SupabaseClient<Database>,
    userId: string,
    transactions: ParsedTransaction[],
    accountId?: number,
  ): Promise<StatementProcessingResult> {
  ```

- [ ] **Step 2: Apply conditional account filter to expenses query**

  Build the expenses query conditionally:

  ```typescript
  let expensesQuery = supabase
    .from("expenses")
    .select("id, description, amount, expense_date, category")
    .eq("user_id", userId)
    .gte("expense_date", extendedStart.toISOString().split("T")[0])
    .lte("expense_date", extendedEnd.toISOString().split("T")[0]);

  if (accountId !== undefined) {
    expensesQuery = expensesQuery.eq("account_id", accountId);
  }

  const expensesResult = await expensesQuery;
  ```

- [ ] **Step 3: Apply conditional account filter to incomes query**

  Do the same for incomes:

  ```typescript
  let incomesQuery = supabase
    .from("incomes")
    .select("id, description, amount, income_date, category")
    .eq("user_id", userId)
    .gte("income_date", extendedStart.toISOString().split("T")[0])
    .lte("income_date", extendedEnd.toISOString().split("T")[0]);

  if (accountId !== undefined) {
    incomesQuery = incomesQuery.eq("account_id", accountId);
  }

  const incomesResult = await incomesQuery;
  ```

- [ ] **Step 4: Replace the existing Promise.all block**

  Remove the old inline `Promise.all([...])` array and replace it with the two sequential awaits above (or wrap the two awaits in `Promise.all` as before). The key change is the conditional `.eq("account_id", accountId)`.

- [ ] **Step 5: Verify no TypeScript errors**

  Run: `npx astro check`
  Expected: No new errors in `transaction-matcher.ts`.

---

### Task 4: Manual end-to-end verification

- [ ] **Step 1: Start the dev server**

  Run: `npm run dev`
  Expected: Server starts at `http://localhost:4321`.

- [ ] **Step 2: Create a new bank account with no entries**

  Via the UI, add a new account.

- [ ] **Step 3: Upload a CSV for that account**

  Use a CSV that contains transactions you know exist in **another** account.

- [ ] **Step 4: Confirm zero cross-account matches**

  The "Matched" tab should show **0** matches. All rows should appear as "New Expenses" or "New Incomes".

---

### Task 5: Commit and open PR

- [ ] **Step 1: Stage all modified files**

  ```bash
  git add src/components/react/BankStatementUpload.tsx src/pages/api/statements/upload.ts src/lib/transaction-matcher.ts
  ```

- [ ] **Step 2: Commit**

  ```bash
  git commit -m "fix: scope statement upload matches to selected bank account

  Ensures CSV transaction matching only considers expenses and incomes
  belonging to the selected account instead of all user entries.

  Co-Authored-By: Paperclip <noreply@paperclip.ing>"
  ```

- [ ] **Step 3: Push and create PR**

  ```bash
  git push -u origin fix/SUP-14-wrong-entries-matched
  gh pr create --title "fix: scope statement upload matches to selected bank account" --body "Closes SUP-14." --base main
  ```

  Capture the PR URL and post it as a comment on SUP-14.
