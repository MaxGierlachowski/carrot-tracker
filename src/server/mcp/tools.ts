/**
 * The tools Claude can call through the MCP endpoint.
 *
 * Every tool runs as the token's owner, scoped to the token's tracker, and goes
 * through the same repositories and services as the web UI -- so a recurring
 * series edited from Claude is split, pruned and re-materialized exactly as it
 * is from the dashboard, and the totals Claude reports are the summary cards'.
 *
 * Results are compact JSON: ids, dates, amounts, names. Claude reads them, so
 * record internals (timestamps, expand blocks) are left out.
 */
import type PocketBase from "pocketbase";
import * as z from "zod";

import { defaultWarnAt } from "@/lib/budgets";
import type {
  Account,
  Budget,
  BudgetSummary,
  RecurringTemplate,
  Transaction,
} from "@/shared/types";

import { getAdminPb } from "../db/pb";
import { HttpError } from "../http";
import * as accountsRepo from "../repositories/accounts";
import * as budgetsRepo from "../repositories/budgets";
import * as categoriesRepo from "../repositories/categories";
import * as recurringRepo from "../repositories/recurring";
import * as transactionsRepo from "../repositories/transactions";
import * as trips from "../repositories/trips";
import { confirmCategories } from "../services/ai/feedback";
import { categorizeNewRows, logCategoryPicks } from "../services/autoCategorize";
import { detail as budgetDetail, listSummaries } from "../services/budgets";
import {
  assignToSeries,
  convertToRecurring,
  deleteSeries,
  deleteTemplate,
  editSeries,
  findSimilar,
  materialize,
  mergeSeries,
  upcoming,
  updateSeries,
} from "../services/recurring";
import { listSuggestions } from "../services/recurringSuggestions";
import { categoryDetail, spendingByCategory, summarize } from "../services/reports";
import { type McpTool, ToolError } from "./protocol";

export interface McpContext {
  /** Acts as the token's owner; collection rules apply. */
  pb: PocketBase;
  userId: string;
  trackerId: string;
}

// ----------------------------------------------------------------- inputs

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), "Not a real date");

const id = z.string().regex(/^[a-z0-9]{15}$/, "Not a Carrot Tracker id");

const money = z
  .number()
  .positive()
  .max(99_999_999.99)
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "At most 2 decimal places");

const txType = z.enum(["expense", "income"]);
const frequency = z.enum(["daily", "weekly", "monthly", "yearly"]);

// ------------------------------------------------------- recurring inputs
const interval = z
  .number()
  .int()
  .min(1)
  .max(52)
  .describe(
    "Repeat every N periods: weekly + 2 is biweekly, monthly + 3 quarterly, monthly + 6 half-yearly.",
  );

const scope = z
  .enum(["single", "future", "all"])
  .default("single")
  .describe(
    "Only for transactions that belong to a recurring series: change just this occurrence, " +
      "this one and every later one, or the whole series.",
  );

const accountRef = z
  .string()
  .min(1)
  .describe("Account name (case-insensitive) or id. Use list_accounts to see them.");

// ---------------------------------------------------------------- helpers

/** Today in the user's timezone, not the container's (usually UTC). */
function today(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.APP_TIMEZONE || "Europe/Vienna",
  }).format(new Date());
}

function monthBounds(ref = today()): { start: string; end: string } {
  const [y, m] = ref.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, "0");
  return { start: `${y}-${mm}-01`, end: `${y}-${mm}-${String(last).padStart(2, "0")}` };
}

function compactTransaction(t: Transaction) {
  return {
    id: t.id,
    date: t.date,
    type: t.type,
    description: t.description,
    amount: t.amount,
    category: t.category,
    account: t.accountName,
    merchant: t.merchant?.name ?? null,
    recurringSeriesId: t.recurringId,
    reconciled: t.reconciled,
  };
}

function compactSeries(s: RecurringTemplate, accounts: Account[]) {
  return {
    id: s.id,
    type: s.type,
    description: s.description,
    amount: s.amount,
    category: s.category,
    frequency: s.frequency,
    interval: s.interval,
    startDate: s.startDate,
    endDate: s.endDate,
    account: accounts.find((a) => a.id === s.accountId)?.name ?? null,
    ...(s.aliases.length ? { alsoKnownAs: s.aliases } : {}),
  };
}

function compactBudget({ budget, status }: BudgetSummary) {
  return {
    id: budget.id,
    title: budget.title,
    amount: budget.amount,
    period: budget.period,
    from: status.windowStart,
    to: status.windowEnd,
    categories: budget.categories,
    spent: status.spent,
    left: status.left,
    daysLeft: status.daysLeft,
    active: status.isActive,
    bookings: status.count,
  };
}

/** A service's deliberate refusal (wrong direction, date taken) reads as a tool error. */
async function asTool<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (err) {
    if (err instanceof HttpError && err.status < 500) throw new ToolError(err.message);
    throw err;
  }
}

async function resolveAccount(ctx: McpContext, ref: string | undefined): Promise<Account | null> {
  if (!ref) return null;
  const accounts = await accountsRepo.listForTracker(ctx.pb, ctx.trackerId);
  const needle = ref.trim().toLowerCase();
  const hit = accounts.find((a) => a.id === ref || a.name.toLowerCase() === needle);
  if (!hit) {
    const names = accounts.map((a) => a.name).join(", ") || "none";
    throw new ToolError(`No account "${ref}". Accounts in this tracker: ${names}.`);
  }
  return hit;
}

/** The transaction, if it is in this tracker. Ids from elsewhere read as missing. */
async function loadTransaction(ctx: McpContext, transactionId: string): Promise<Transaction> {
  const [row] = await transactionsRepo.listAll(
    ctx.pb,
    { trackerId: ctx.trackerId, ids: [transactionId] },
    { limit: 1 },
  );
  if (!row) throw new ToolError(`No transaction ${transactionId} in this tracker.`);
  return row;
}

async function loadSeries(ctx: McpContext, seriesId: string): Promise<RecurringTemplate> {
  const series = (await recurringRepo.listForTracker(ctx.pb, ctx.trackerId)).find(
    (s) => s.id === seriesId,
  );
  if (!series) throw new ToolError(`No recurring series ${seriesId} in this tracker.`);
  return series;
}

async function loadBudget(ctx: McpContext, budgetId: string): Promise<Budget> {
  const budget = await budgetsRepo.getInTracker(ctx.pb, ctx.trackerId, budgetId);
  if (!budget) throw new ToolError(`No budget ${budgetId} in this tracker.`);
  return budget;
}

/** Categories are free text, but a typo should not quietly create a new one. */
async function checkCategory(ctx: McpContext, category: string, type: "expense" | "income") {
  const known = await categoriesRepo.listForTracker(ctx.pb, ctx.trackerId, type);
  const normalized = category.trim().toLowerCase();
  const match = known.find((c) => c.name.toLowerCase() === normalized);
  if (!match) {
    throw new ToolError(
      `Unknown ${type} category "${category}". Known: ${known.map((c) => c.name).join(", ")}. ` +
        "Use create_category first if a new one is really wanted.",
    );
  }
  return match.name;
}

// ------------------------------------------------------------------ tools

/** Infers each tool's argument type from its own schema. */
const tool = <S extends z.ZodType>(t: McpTool<McpContext, S>): McpTool<McpContext, S> => t;

const getOverview = tool({
  name: "get_overview",
  title: "Income, spending and balance for a period",
  description:
    "Totals for a period: income, expenses, balance, money moved between own accounts, and the " +
    "top spending categories. Transfers between the user's own accounts are excluded from the " +
    "totals. Defaults to the current calendar month.",
  annotations: { readOnlyHint: true },
  input: z.object({
    startDate: date.optional().describe("First day, inclusive. Defaults to the 1st of this month."),
    endDate: date.optional().describe("Last day, inclusive. Defaults to the end of this month."),
    account: accountRef.optional(),
  }),
  async run(args, ctx) {
    const a = args;
    const month = monthBounds();
    const startDate = a.startDate ?? month.start;
    const endDate = a.endDate ?? month.end;
    const account = await resolveAccount(ctx, a.account);
    const scopeArgs = {
      trackerId: ctx.trackerId,
      userId: ctx.userId,
      startDate,
      endDate,
      accountId: account?.id,
    };
    const summary = await summarize(ctx.pb, scopeArgs);
    const { categories } = await spendingByCategory(ctx.pb, scopeArgs);
    return {
      period: { startDate, endDate },
      account: account?.name ?? "all accounts",
      currency: "EUR",
      ...summary,
      topCategories: categories.slice(0, 8),
    };
  },
});

const spendingByCategoryTool = tool({
  name: "get_spending_by_category",
  title: "Spending per category",
  description:
    "Expenses grouped by category for a period, largest first, with share of total. " +
    "Defaults to the current calendar month.",
  annotations: { readOnlyHint: true },
  input: z.object({
    startDate: date.optional(),
    endDate: date.optional(),
    account: accountRef.optional(),
  }),
  async run(args, ctx) {
    const a = args;
    const month = monthBounds();
    const account = await resolveAccount(ctx, a.account);
    return spendingByCategory(ctx.pb, {
      trackerId: ctx.trackerId,
      userId: ctx.userId,
      startDate: a.startDate ?? month.start,
      endDate: a.endDate ?? month.end,
      accountId: account?.id,
    });
  },
});

const listTransactionsInput = z.object({
  startDate: date.optional(),
  endDate: date.optional(),
  type: txType.optional(),
  category: z.string().optional().describe("Exact category name."),
  search: z.string().max(200).optional().describe("Text the description contains."),
  account: accountRef.optional(),
  limit: z.number().int().min(1).max(200).default(50),
});

const listTransactions = tool({
  name: "list_transactions",
  title: "Find transactions",
  description:
    "Lists transactions, newest first, filtered by date range, type, category, account or " +
    "description text. Use it to find a transaction's id before editing or deleting it.",
  annotations: { readOnlyHint: true },
  input: listTransactionsInput,
  async run(args, ctx) {
    const a = args;
    const account = await resolveAccount(ctx, a.account);
    await materialize(ctx.pb, ctx.trackerId, ctx.userId, a.startDate, a.endDate);
    const page = await transactionsRepo.list(
      ctx.pb,
      {
        trackerId: ctx.trackerId,
        startDate: a.startDate,
        endDate: a.endDate,
        type: a.type,
        category: a.category,
        search: a.search,
        accountId: account?.id,
      },
      { perPage: a.limit, sort: transactionsRepo.sortExpression("date", "desc") },
    );
    return {
      total: page.total,
      returned: page.items.length,
      transactions: page.items.map(compactTransaction),
    };
  },
});

const addTransactionInput = z.object({
  type: txType,
  description: z.string().trim().min(1).max(500).describe("Who or what, e.g. 'Billa groceries'."),
  amount: money.describe("Positive amount in EUR; the direction comes from `type`."),
  date: date.optional().describe("Defaults to today."),
  category: z
    .string()
    .optional()
    .describe("Category name. Leave out to pick one automatically from the description."),
  account: accountRef.optional(),
});

const addTransaction = tool({
  name: "add_transaction",
  title: "Record an expense or income",
  description:
    "Creates one expense or income. Without a category, one is chosen the same way bank imports " +
    "are categorized: how this merchant was filed before, then AI (if enabled), then keywords.",
  input: addTransactionInput,
  async run(args, ctx) {
    const a = args;
    const account = await resolveAccount(ctx, a.account);
    const txDate = a.date ?? today();
    const adminPb = await getAdminPb();
    const [pick] = await categorizeNewRows(ctx.pb, adminPb, ctx.trackerId, [
      { type: a.type, description: a.description, amount: a.amount, date: txDate },
    ]);
    const category = a.category ? await checkCategory(ctx, a.category, a.type) : pick!.category;

    const created = await transactionsRepo.create(ctx.pb, {
      trackerId: ctx.trackerId,
      userId: ctx.userId,
      type: a.type,
      description: a.description,
      amount: a.amount,
      date: txDate,
      category,
      categorySource: a.category ? "manual" : pick!.categorySource,
      categoryStatus: a.category ? "confirmed" : pick!.categoryStatus,
      accountId: account?.id ?? null,
      merchantId: pick!.merchantId,
    });
    if (!a.category) {
      await logCategoryPicks(adminPb, ctx.trackerId, ctx.userId, [
        { transactionId: created.id, pick: pick! },
      ]);
    }
    return { created: compactTransaction(created) };
  },
});

const updateTransactionInput = z.object({
  id,
  description: z.string().trim().min(1).max(500).optional(),
  amount: money.optional(),
  date: date.optional().describe("Ignored for recurring occurrences unless scope is 'single'."),
  category: z.string().optional(),
  account: accountRef.optional().describe("Account name or id; pass 'none' to clear it."),
  scope,
});

const updateTransaction = tool({
  name: "update_transaction",
  title: "Edit a transaction",
  description:
    "Changes a transaction's description, amount, date, category or account. For a recurring " +
    "occurrence, `scope` decides whether the change applies to it alone, to it and later ones, " +
    "or to the whole series.",
  annotations: { idempotentHint: true },
  input: updateTransactionInput,
  async run(args, ctx) {
    const a = args;
    const tx = await loadTransaction(ctx, a.id);
    const accountId =
      a.account === undefined
        ? undefined
        : a.account.toLowerCase() === "none"
          ? null
          : (await resolveAccount(ctx, a.account))!.id;
    const category = a.category ? await checkCategory(ctx, a.category, tx.type) : undefined;
    const changes = { description: a.description, amount: a.amount, category, accountId };

    if (tx.recurringId && a.scope !== "single") {
      const series = await loadSeries(ctx, tx.recurringId);
      await editSeries(ctx.pb, tx.id, series, tx.date, a.scope, changes, {
        trackerId: ctx.trackerId,
        userId: ctx.userId,
      });
      return { updated: compactTransaction(await loadTransaction(ctx, tx.id)), scope: a.scope };
    }

    if (tx.recurringId && a.scope === "single") {
      // Detaches the occurrence, so the series stops overwriting it.
      const series = await loadSeries(ctx, tx.recurringId);
      await editSeries(ctx.pb, tx.id, series, tx.date, "single", changes, {
        trackerId: ctx.trackerId,
        userId: ctx.userId,
      });
      if (a.date) await transactionsRepo.update(ctx.pb, tx.id, { date: a.date });
      return { updated: compactTransaction(await loadTransaction(ctx, tx.id)), scope: "single" };
    }

    if (category && category !== tx.category) {
      // Confirms the row, learns a rule for its merchant, logs the correction.
      await confirmCategories(
        ctx.pb,
        await getAdminPb(),
        ctx.trackerId,
        [{ id: tx.id, category }],
        ctx.userId,
      );
    }
    const updated = await transactionsRepo.update(ctx.pb, tx.id, {
      ...changes,
      date: a.date,
      categorySource: category && category !== tx.category ? "manual" : undefined,
    });
    return { updated: compactTransaction(updated) };
  },
});

const deleteTransactionInput = z.object({ id, scope });

const deleteTransaction = tool({
  name: "delete_transaction",
  title: "Delete a transaction",
  description:
    "Deletes a transaction. For a recurring occurrence, `scope` 'future' also deletes later " +
    "occurrences and ends the series; 'all' deletes the series and every occurrence. " +
    "Confirm with the user before deleting.",
  annotations: { destructiveHint: true },
  input: deleteTransactionInput,
  async run(args, ctx) {
    const a = args;
    const tx = await loadTransaction(ctx, a.id);
    if (tx.recurringId) {
      const series = await loadSeries(ctx, tx.recurringId);
      await deleteSeries(ctx.pb, tx.id, series, tx.date, a.scope, ctx.trackerId);
      return { deleted: compactTransaction(tx), scope: a.scope };
    }
    await transactionsRepo.remove(ctx.pb, tx.id);
    return { deleted: compactTransaction(tx) };
  },
});

const listCategories = tool({
  name: "list_categories",
  title: "List categories",
  description: "The expense and income categories this tracker uses.",
  annotations: { readOnlyHint: true },
  input: z.object({ type: txType.optional() }),
  async run(args, ctx) {
    const a = args;
    const rows = await categoriesRepo.listForTracker(ctx.pb, ctx.trackerId, a.type);
    return rows.map((c) => ({ name: c.name, type: c.type, emoji: c.emoji }));
  },
});

const createCategoryInput = z.object({
  name: z.string().trim().min(1).max(100),
  type: txType,
  emoji: z.string().max(16).optional(),
});

const createCategory = tool({
  name: "create_category",
  title: "Create a category",
  description: "Adds a custom expense or income category to this tracker.",
  input: createCategoryInput,
  async run(args, ctx) {
    const a = args;
    const created = await categoriesRepo.create(ctx.pb, ctx.trackerId, {
      name: a.name.toLowerCase(),
      type: a.type,
      emoji: a.emoji,
    });
    return { created };
  },
});

const listAccounts = tool({
  name: "list_accounts",
  title: "List bank accounts",
  description: "The accounts transactions can be assigned to.",
  annotations: { readOnlyHint: true },
  input: z.object({}),
  async run(_args, ctx) {
    return accountsRepo.listForTracker(ctx.pb, ctx.trackerId);
  },
});

const listRecurring = tool({
  name: "list_recurring",
  title: "List subscriptions and recurring payments",
  description:
    "Recurring series (subscriptions, rent, salary...) with their amount, frequency and dates. " +
    "An open-ended series has endDate null.",
  annotations: { readOnlyHint: true },
  input: z.object({
    type: txType.optional(),
    activeOnly: z.boolean().default(false).describe("Hide series that have already ended."),
  }),
  async run(args, ctx) {
    const a = args;
    const accounts = await accountsRepo.listForTracker(ctx.pb, ctx.trackerId);
    const now = today();
    const series = (await recurringRepo.listForTracker(ctx.pb, ctx.trackerId, a.type)).filter(
      (s) => !a.activeOnly || !s.endDate || s.endDate >= now,
    );
    const monthlyCost = (s: RecurringTemplate) =>
      (({ daily: 30.44, weekly: 4.35, monthly: 1, yearly: 1 / 12 })[s.frequency] * s.amount) /
      s.interval;
    const active = series.filter((s) => !s.endDate || s.endDate >= now);
    return {
      series: series.map((s) => compactSeries(s, accounts)),
      approxMonthlyExpenses:
        Math.round(
          active.filter((s) => s.type === "expense").reduce((t, s) => t + monthlyCost(s), 0) * 100,
        ) / 100,
    };
  },
});

const createRecurringInput = z.object({
  type: txType,
  description: z.string().trim().min(1).max(500),
  amount: money,
  category: z.string(),
  frequency,
  interval: interval.optional(),
  startDate: date.describe("Date of the first occurrence; later ones repeat from it."),
  endDate: date.optional(),
  account: accountRef.optional(),
});

const createRecurring = tool({
  name: "create_recurring",
  title: "Create a subscription or recurring payment",
  description:
    "Creates a recurring series. Occurrences are generated automatically, and bank imports that " +
    "match one are reconciled against it instead of being added twice.",
  input: createRecurringInput,
  async run(args, ctx) {
    const a = args;
    const account = await resolveAccount(ctx, a.account);
    const category = await checkCategory(ctx, a.category, a.type);
    const series = await recurringRepo.create(ctx.pb, {
      trackerId: ctx.trackerId,
      userId: ctx.userId,
      type: a.type,
      description: a.description,
      amount: a.amount,
      category,
      frequency: a.frequency,
      interval: a.interval,
      startDate: a.startDate,
      endDate: a.endDate ?? null,
      accountId: account?.id ?? null,
    });
    const accounts = await accountsRepo.listForTracker(ctx.pb, ctx.trackerId);
    return { created: compactSeries(series, accounts) };
  },
});

const updateRecurringInput = z.object({
  id,
  description: z.string().trim().min(1).max(500).optional(),
  amount: money.optional(),
  category: z.string().optional(),
  frequency: frequency.optional(),
  interval: interval.optional(),
  startDate: date.optional(),
  endDate: date
    .nullable()
    .optional()
    .describe("Set to end (cancel) the series on that date; null makes it open-ended again."),
  account: accountRef.optional(),
});

const updateRecurring = tool({
  name: "update_recurring",
  title: "Edit or cancel a subscription",
  description:
    "Changes a recurring series and the occurrences it already produced. To cancel a " +
    "subscription, set endDate to its last payment date: past payments are kept.",
  annotations: { idempotentHint: true },
  input: updateRecurringInput,
  async run(args, ctx) {
    const a = args;
    const series = await loadSeries(ctx, a.id);
    const account = await resolveAccount(ctx, a.account);
    const category = a.category ? await checkCategory(ctx, a.category, series.type) : undefined;
    const result = await updateSeries(
      ctx.pb,
      series,
      {
        description: a.description,
        amount: a.amount,
        category,
        frequency: a.frequency,
        interval: a.interval,
        startDate: a.startDate,
        endDate: a.endDate,
        accountId: account?.id,
      },
      { trackerId: ctx.trackerId, userId: ctx.userId },
    );
    const accounts = await accountsRepo.listForTracker(ctx.pb, ctx.trackerId);
    return {
      updated: compactSeries(result.template, accounts),
      occurrencesUpdated: result.updated,
      occurrencesRemoved: result.removed,
      occurrencesCreated: result.created,
    };
  },
});

const deleteRecurringInput = z.object({
  id,
  deleteOccurrences: z
    .boolean()
    .default(false)
    .describe("Also delete every transaction it produced. Default keeps them as one-offs."),
});

const deleteRecurring = tool({
  name: "delete_recurring",
  title: "Delete a recurring series",
  description:
    "Removes a recurring series. Its past transactions are kept as standalone rows unless " +
    "deleteOccurrences is true. To stop a subscription but keep its history, prefer " +
    "update_recurring with an endDate. Confirm with the user first.",
  annotations: { destructiveHint: true },
  input: deleteRecurringInput,
  async run(args, ctx) {
    const a = args;
    const series = await loadSeries(ctx, a.id);
    const { detached } = await deleteTemplate(ctx.pb, series.id, ctx.trackerId, {
      deleteOccurrences: a.deleteOccurrences,
    });
    return { deleted: series.description, keptAsOneOffs: detached };
  },
});

const convertInput = z.object({
  transactionId: id,
  frequency,
  interval: interval.optional(),
  includeSimilar: z
    .boolean()
    .default(true)
    .describe("Also attach other payments to the same payee with a similar amount."),
});

const convertToRecurringTool = tool({
  name: "convert_to_recurring",
  title: "Turn a payment into a subscription",
  description:
    "Makes an existing transaction part of a new recurring series (e.g. a Netflix payment " +
    "becomes a monthly subscription). Look-alike payments to the same payee can be attached; " +
    "they become the series' history, and no extra rows are generated for dates they cover.",
  input: convertInput,
  async run(args, ctx) {
    const a = args;
    const tx = await loadTransaction(ctx, a.transactionId);
    if (tx.recurringId) throw new ToolError("That transaction already belongs to a series.");

    const similar = a.includeSimilar ? await findSimilar(ctx.pb, ctx.trackerId, tx) : [];
    const { template, attached } = await convertToRecurring(
      ctx.pb,
      {
        trackerId: ctx.trackerId,
        userId: ctx.userId,
        type: tx.type,
        description: tx.description,
        amount: tx.amount,
        category: tx.category,
        frequency: a.frequency,
        interval: a.interval,
        accountId: tx.accountId,
      },
      [tx, ...similar],
    );
    const accounts = await accountsRepo.listForTracker(ctx.pb, ctx.trackerId);
    return { series: compactSeries(template, accounts), attached: Math.max(0, attached - 1) };
  },
});

const addToRecurring = tool({
  name: "add_to_recurring",
  title: "Add a payment to a subscription",
  description:
    "Adds an existing transaction to an existing recurring series when it was not recognised " +
    "automatically (e.g. the bank used another name). The placeholder the series generated " +
    "for that payment is removed so nothing counts twice, and the payee name is remembered " +
    "so future bookings under it match.",
  annotations: { idempotentHint: true },
  input: z.object({ transactionId: id, seriesId: id }),
  async run(args, ctx) {
    const tx = await loadTransaction(ctx, args.transactionId);
    const series = await loadSeries(ctx, args.seriesId);
    const { replaced } = await asTool(assignToSeries(ctx.pb, ctx.trackerId, tx, series));
    return { series: series.description, replacedPlaceholders: replaced };
  },
});

const mergeRecurring = tool({
  name: "merge_recurring",
  title: "Merge two subscriptions",
  description:
    "Merges one recurring series into another when both are the same payment (e.g. a renamed " +
    "subscription). All bookings move to keepSeriesId, generated placeholders that would " +
    "double count a payment are removed, and mergeSeriesId is deleted. Confirm with the user " +
    "first.",
  annotations: { destructiveHint: true },
  input: z.object({
    keepSeriesId: id.describe("The series that stays."),
    mergeSeriesId: id.describe("The series merged into it and then deleted."),
  }),
  async run(args, ctx) {
    const keep = await loadSeries(ctx, args.keepSeriesId);
    const source = await loadSeries(ctx, args.mergeSeriesId);
    const result = await asTool(mergeSeries(ctx.pb, ctx.trackerId, keep, source));
    const accounts = await accountsRepo.listForTracker(ctx.pb, ctx.trackerId);
    return {
      series: compactSeries(result.template, accounts),
      moved: result.moved,
      removedPlaceholders: result.removed,
      keptAsOneOffs: result.detached,
    };
  },
});

const upcomingPayments = tool({
  name: "list_upcoming_payments",
  title: "Upcoming recurring payments",
  description:
    "Recurring payments and incomes expected in the next days, soonest first. These are " +
    "expectations, not transactions: they are not part of any total until they are booked.",
  annotations: { readOnlyHint: true },
  input: z.object({ days: z.number().int().min(1).max(366).default(30) }),
  async run(args, ctx) {
    const items = await upcoming(ctx.pb, ctx.trackerId, args.days);
    return items.map((u) => ({
      seriesId: u.seriesId,
      date: u.date,
      type: u.type,
      description: u.description,
      expectedAmount: u.amount,
      category: u.category,
      merchant: u.merchant?.name ?? null,
    }));
  },
});

const recurringSuggestions = tool({
  name: "list_recurring_suggestions",
  title: "Find recurring payments that are not set up yet",
  description:
    "Payments that repeat on a schedule (subscriptions, rent, salary, insurance) found in the " +
    "last ~15 months but not yet a recurring series. Read-only; to set one up, use " +
    "convert_to_recurring on one of its transactionIds.",
  annotations: { readOnlyHint: true },
  input: z.object({}),
  async run(_args, ctx) {
    const items = await listSuggestions(ctx.pb, ctx.trackerId);
    return items.map((s) => ({
      description: s.description,
      type: s.type,
      cadence: s.cadence,
      amount: s.amount,
      confidence: s.confidence,
      lastDate: s.lastDate,
      nextExpectedDate: s.nextExpectedDate,
      transactionIds: s.transactionIds,
    }));
  },
});

const listTrips = tool({
  name: "list_trips",
  title: "List trips",
  description: "The trips in this tracker, with how many transactions each holds.",
  annotations: { readOnlyHint: true },
  input: z.object({}),
  async run(_args, ctx) {
    const rows = await trips.listForTracker(ctx.pb, ctx.trackerId, ctx.userId);
    return rows.map((t) => ({
      id: t.id,
      title: t.title,
      startDate: t.startDate,
      endDate: t.endDate,
      transactionCount: t.transactionIds.length,
    }));
  },
});

const assignToTripInput = z.object({
  tripId: id,
  transactionIds: z.array(id).min(1).max(200),
  remove: z.boolean().default(false).describe("Detach the transactions instead of adding them."),
});

const assignToTrip = tool({
  name: "assign_to_trip",
  title: "Add transactions to a trip",
  description: "Adds transactions to a trip, or removes them with remove: true.",
  annotations: { idempotentHint: true },
  input: assignToTripInput,
  async run(args, ctx) {
    const a = args;
    const trip = await trips.getInTracker(ctx.pb, ctx.trackerId, a.tripId, ctx.userId);
    if (!trip) throw new ToolError(`No trip ${a.tripId}.`);
    for (const txId of a.transactionIds) await loadTransaction(ctx, txId);
    const updated = a.remove
      ? await trips.unlinkTransactions(ctx.pb, trip.id, a.transactionIds)
      : await trips.linkTransactions(ctx.pb, trip.id, a.transactionIds);
    return { trip: updated.title, transactionCount: updated.transactionIds.length };
  },
});

const listBudgets = tool({
  name: "list_budgets",
  title: "List budgets",
  description:
    "The budgets in this tracker with where each stands in its current period: amount, " +
    "spent, left, days left. Use it for questions like how much is left for Christmas gifts.",
  annotations: { readOnlyHint: true },
  input: z.object({}),
  async run(_args, ctx) {
    const rows = await listSummaries(ctx.pb, ctx.trackerId);
    return rows.map(compactBudget);
  },
});

const budgetInput = z.object({
  title: z.string().trim().min(1).max(200),
  amount: money.max(10_000_000).describe("The limit in EUR for each period."),
  period: z
    .enum(["monthly", "yearly", "range"])
    .describe("monthly and yearly start again every period; range runs once, between two dates."),
  startDate: date.describe("First day, only for period range."),
  endDate: date.describe("Last day, only for period range."),
  categories: z
    .array(z.string())
    .max(50)
    .describe(
      "Expense categories that count on their own, see list_categories. " +
        "Empty: only transactions added with assign_to_budget count.",
    ),
  emoji: z.string().trim().max(16),
  warnAt: z.number().int().min(0).max(100).describe("Warn at this percentage used; 0 is off."),
});

/** Only a range has dates, and it needs both. */
function budgetDates(period: Budget["period"], start?: string | null, end?: string | null) {
  if (period !== "range") return { startDate: null, endDate: null };
  if (!start || !end || start > end) {
    throw new ToolError("A date range needs startDate and endDate, in that order.");
  }
  return { startDate: start, endDate: end };
}

const checkBudgetCategories = (ctx: McpContext, categories: string[]) =>
  Promise.all(categories.map((c) => checkCategory(ctx, c, "expense")));

const getBudgetDetails = tool({
  name: "get_budget_details",
  title: "Budget details",
  description: "One budget with where it stands and the transactions that count for it.",
  annotations: { readOnlyHint: true },
  input: z.object({ id }),
  async run(args, ctx) {
    const budget = await loadBudget(ctx, args.id);
    const found = await budgetDetail(ctx.pb, ctx.trackerId, budget);
    return { ...compactBudget(found), transactions: found.transactions.map(compactTransaction) };
  },
});

const createBudget = tool({
  name: "create_budget",
  title: "Create a budget",
  description:
    "Adds a spending limit, for every month, every year or a date range. Check list_budgets " +
    "first so the same budget is not created twice.",
  input: budgetInput.partial().required({ title: true, amount: true, period: true }),
  async run(args, ctx) {
    const { categories = [], startDate, endDate, ...rest } = args;
    const created = await budgetsRepo.create(ctx.pb, ctx.userId, ctx.trackerId, {
      askOnMatch: true,
      notifyEach: true,
      warnAt: defaultWarnAt,
      ...rest,
      ...budgetDates(args.period, startDate, endDate),
      categories: await checkBudgetCategories(ctx, categories),
    });
    return { created: compactBudget(await budgetDetail(ctx.pb, ctx.trackerId, created)) };
  },
});

const updateBudget = tool({
  name: "update_budget",
  title: "Edit a budget",
  description:
    "Changes a budget. Fields left out stay as they are; categories replaces the whole list.",
  annotations: { idempotentHint: true },
  input: budgetInput.partial().extend({ id }),
  async run(args, ctx) {
    const { id: budgetId, categories, startDate, endDate, ...rest } = args;
    const budget = await loadBudget(ctx, budgetId);
    const updated = await budgetsRepo.update(ctx.pb, budget.id, {
      ...rest,
      ...budgetDates(
        args.period ?? budget.period,
        startDate ?? budget.startDate,
        endDate ?? budget.endDate,
      ),
      categories: categories && (await checkBudgetCategories(ctx, categories)),
    });
    return { updated: compactBudget(await budgetDetail(ctx.pb, ctx.trackerId, updated)) };
  },
});

const deleteBudget = tool({
  name: "delete_budget",
  title: "Delete a budget",
  description:
    "Deletes a budget and its planned items. The transactions stay. " +
    "Confirm with the user before deleting.",
  annotations: { destructiveHint: true },
  input: z.object({ id }),
  async run(args, ctx) {
    const budget = await loadBudget(ctx, args.id);
    await budgetsRepo.remove(ctx.pb, budget.id);
    return { deleted: budget.title };
  },
});

const assignToBudget = tool({
  name: "assign_to_budget",
  title: "Add transactions to a budget",
  description:
    "Counts transactions in a budget, or takes them out with remove: true (also ones that " +
    "count through their category).",
  annotations: { idempotentHint: true },
  input: z.object({
    budgetId: id,
    transactionIds: z.array(id).min(1).max(200),
    remove: z.boolean().default(false).describe("Take the transactions out instead."),
  }),
  async run(args, ctx) {
    const budget = await loadBudget(ctx, args.budgetId);
    for (const txId of args.transactionIds) await loadTransaction(ctx, txId);
    const updated = args.remove
      ? await budgetsRepo.exclude(ctx.pb, budget.id, args.transactionIds)
      : await budgetsRepo.include(ctx.pb, budget.id, args.transactionIds);
    return { budget: updated.title, addedByHand: updated.transactionIds.length };
  },
});

const categoryDetailTool = tool({
  name: "get_category_details",
  title: "Category details",
  description:
    "One expense category for a period: its bookings largest first, and the accounts and " +
    "merchants with the most spending in it. Use list_categories for the names. " +
    "Defaults to the current calendar month.",
  annotations: { readOnlyHint: true },
  input: z.object({
    category: z.string().min(1).describe("Category name, as list_categories returns it."),
    startDate: date.optional(),
    endDate: date.optional(),
    account: accountRef.optional(),
    limit: z
      .number()
      .int()
      .min(1)
      .max(200)
      .optional()
      .describe("Most bookings to return. Defaults to 25."),
  }),
  async run(args, ctx) {
    const a = args;
    const month = monthBounds();
    const account = await resolveAccount(ctx, a.account);
    const detail = await categoryDetail(
      ctx.pb,
      {
        trackerId: ctx.trackerId,
        userId: ctx.userId,
        startDate: a.startDate ?? month.start,
        endDate: a.endDate ?? month.end,
        accountId: account?.id,
      },
      a.category,
    );
    const limit = a.limit ?? 25;
    return {
      ...detail,
      transactions: detail.transactions.slice(0, limit).map((t) => ({
        id: t.id,
        date: t.date,
        description: t.description,
        amount: t.amount,
        account: t.accountName,
        merchant: t.merchant?.name ?? null,
      })),
      truncated: detail.transactions.length > limit,
    };
  },
});

export const coreTools: ReadonlyArray<McpTool<McpContext, z.ZodType>> = [
  getOverview,
  spendingByCategoryTool,
  categoryDetailTool,
  listTransactions,
  addTransaction,
  updateTransaction,
  deleteTransaction,
  listCategories,
  createCategory,
  listAccounts,
  listRecurring,
  createRecurring,
  updateRecurring,
  deleteRecurring,
  convertToRecurringTool,
  addToRecurring,
  mergeRecurring,
  upcomingPayments,
  recurringSuggestions,
  listTrips,
  assignToTrip,
  listBudgets,
  getBudgetDetails,
  createBudget,
  updateBudget,
  deleteBudget,
  assignToBudget,
];
