/**
 * The demo's answers to the API routes, by method and path below `/api`. Each
 * mirrors the route of the same name in `src/pages/api`: the same schemas
 * check the input and the same shared rules compute the totals.
 *
 * A route that is missing here answers "Not available in the demo", which is
 * right for whatever needs a bank, an email or another account.
 */
import type { z } from "zod";

import { checkBooking, pendingBookings } from "@/lib/budgetCheck";
import { getCategoryEmoji } from "@/lib/categories";
import { buildCategoryDetail } from "@/lib/categoryDetail";
import { daysBetween, shiftDays } from "@/lib/dates";
import { t, tn } from "@/lib/i18n";
import { suggestCategory } from "@/lib/matching-score";
import { merchantKey } from "@/lib/merchantKey";
import { detectRecurring } from "@/lib/recurring/detect";
import { planMerge, withAliases } from "@/lib/recurring/merge";
import { toleranceDays } from "@/lib/recurring/schedule";
import { buildStatistics, summarizeRows, totalsByCategory } from "@/lib/reports";
import { buildTransactionPage, transferRows } from "@/lib/transactionPage";
import { totalsOfTrips } from "@/lib/trips";
import * as schemas from "@/shared/schemas";
import type {
  ActiveAi,
  BankSyncResult,
  Budget,
  CategorizationResult,
  Id,
  OpenGroup,
  RecurringTemplate,
  SupportMessage,
  TrackerSettings,
  Transaction,
  Trip,
} from "@/shared/types";

import {
  evaluateBudgets,
  isOpen,
  load,
  loadCounted,
  materialize,
  present,
  similarTo,
  upcoming,
} from "./book";
import { createDemoState, type DemoState, newId, newSeries, newTransaction, today } from "./seed";
import { DEMO_TRACKER_ID } from "./session";
import { sampleStatement } from "./statement";

export class DemoError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const notAvailable = () =>
  new DemoError(400, t("Not available in the demo. It works with your own account."));

interface Request {
  state: DemoState;
  /** The `:name` parts of the path. */
  params: Record<string, string>;
  query: Record<string, string>;
  body: unknown;
}

type Handler = (request: Request) => unknown;

function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value ?? {});
  if (!result.success) throw new DemoError(400, t(result.error.issues[0]!.message));
  return result.data;
}

/** The record with this id, or a 404. */
function find<T extends { id: Id }>(list: T[], id: Id): T {
  const item = list.find((entry) => entry.id === id);
  if (!item) throw new DemoError(404, t("Not found"));
  return item;
}

function remove<T extends { id: Id }>(list: T[], id: Id): { success: true } {
  list.splice(list.indexOf(find(list, id)), 1);
  return { success: true };
}

/** Copies the fields that are set; a field left out stays as it is. */
function assign<T extends object>(target: T, changes: Partial<T>): T {
  const set = Object.entries(changes).filter(([, value]) => value !== undefined);
  return Object.assign(target, Object.fromEntries(set));
}

const withoutIds = (list: Id[], ids: Id[]) => list.filter((id) => !ids.includes(id));
const withIds = (list: Id[], ids: Id[]) => [...new Set([...list, ...ids])];

// ------------------------------------------------------------- transactions

function removeTransactions(state: DemoState, ids: Id[]): void {
  state.transactions = state.transactions.filter((tx) => !ids.includes(tx.id));
  for (const owner of [...state.trips, ...state.budgets, ...state.budgetItems]) {
    owner.transactionIds = withoutIds(owner.transactionIds, ids);
  }
}

/** A hand-picked category is confirmed and teaches a rule for its merchant. */
function setCategory(state: DemoState, rows: Transaction[], category: string) {
  const rules = new Set<string>();
  for (const tx of rows) {
    const key = merchantKey(tx.description);
    Object.assign(tx, { category, categorySource: "manual", categoryStatus: "confirmed" });
    if (!key) continue;
    rules.add(key);
    const rule = state.rules.find((r) => r.merchantKey === key && r.type === tx.type);
    const updated = new Date().toISOString();
    if (rule) Object.assign(rule, { category, updated });
    else state.rules.push({ id: newId(state), type: tx.type, merchantKey: key, category, updated });
  }
  return { confirmed: rows.map((tx) => tx.id), rules: [...rules] };
}

/** Takes one date out of its series, or the next read would book it again. */
function skipOccurrence(state: DemoState, tx: Transaction): void {
  if (tx.recurringId) find(state.series, tx.recurringId).excludedDates.push(tx.date);
}

function updateTransaction({ state, params, query, body }: Request) {
  const tx = find(state.transactions, params.id!);
  const { category, ...changes } = parse(schemas.updateTransactionBody, body);
  const mode = parse(schemas.seriesMode, query.mode ?? "single");
  if (tx.recurringId && mode !== "single") {
    updateSeriesFrom(state, tx, mode, { ...changes, category });
    return { data: present(state, tx) };
  }
  if (category && category !== tx.category) setCategory(state, [tx], category);
  if (tx.recurringId && changes.date && changes.date !== tx.date) skipOccurrence(state, tx);
  delete changes.categorySource;
  assign(tx, changes as Partial<Transaction>);
  return { data: present(state, tx) };
}

function deleteTransaction({ state, params, query }: Request) {
  const tx = find(state.transactions, params.id!);
  const mode = parse(schemas.seriesMode, query.mode ?? "single");
  const { recurringId, date } = tx;
  if (!recurringId || mode === "single") {
    skipOccurrence(state, tx);
    removeTransactions(state, [tx.id]);
    return { success: true };
  }
  const from = mode === "all" ? "" : date;
  const rows = state.transactions.filter((r) => r.recurringId === recurringId && r.date >= from);
  removeTransactions(
    state,
    rows.map((r) => r.id),
  );
  const series = find(state.series, recurringId);
  if (mode === "all" || date <= series.startDate) remove(state.series, recurringId);
  else series.endDate = shiftDays(date, -1);
  return { success: true };
}

function runBulk({ state, body }: Request) {
  const action = parse(schemas.bulkTransactionsBody, body);
  const rows = action.ids.map((id) => find(state.transactions, id));
  if (action.action === "delete") {
    rows.forEach((tx) => skipOccurrence(state, tx));
    removeTransactions(state, action.ids);
  } else if (action.action === "setCategory") {
    setCategory(state, rows, action.value);
  } else if (action.action === "setAccount") {
    rows.forEach((tx) => (tx.accountId = action.value));
  } else {
    const trip = find(state.trips, action.value);
    trip.transactionIds = withIds(trip.transactionIds, action.ids);
  }
  return { data: { action: action.action, affected: rows.length } };
}

function listTransactions({ state, query }: Request) {
  const q = parse(schemas.transactionQuery, query);
  const { rows, pairs, counted } = load(state, q);
  const search = q.search?.toLowerCase();
  const matches = (tx: { description: string }) =>
    !search || tx.description.toLowerCase().includes(search);
  const page = buildTransactionPage(
    counted.filter((tx) => matches(tx) && (!q.aiCategorized || tx.categorySource === "ai")),
    transferRows(rows, pairs).filter(matches),
    q,
  );
  return { ...page, transferPairs: pairs, aiEnabled: state.settings.aiEnabled };
}

// ------------------------------------------------------------------- series

type SeriesChanges = z.infer<typeof schemas.updateRecurringBody>;

/** The bookings of a series take over its new name, amount, category and account. */
function propagate(state: DemoState, seriesId: Id, changes: SeriesChanges): void {
  const { description, amount, category, accountId } = changes;
  for (const tx of state.transactions) {
    if (tx.recurringId === seriesId) assign(tx, { description, amount, category, accountId });
  }
}

function updateSeries({ state, params, body }: Request) {
  const series = find(state.series, params.id!);
  const changes = parse(schemas.updateRecurringBody, body);
  assign(series, changes as Partial<RecurringTemplate>);
  propagate(state, series.id, changes);
  // Rows the series made up are booked again on the new schedule.
  const stale = state.transactions.filter((tx) => tx.recurringId === series.id && tx.generated);
  removeTransactions(
    state,
    stale.map((tx) => tx.id),
  );
  return { data: series };
}

/** An edit of one booking that reaches the later ones or the whole series. */
function updateSeriesFrom(
  state: DemoState,
  tx: Transaction,
  mode: "future" | "all",
  changes: SeriesChanges,
): void {
  const { description, amount, category, accountId } = changes;
  let series = find(state.series, tx.recurringId!);
  if (mode === "future" && tx.date > series.startDate) {
    const later = newSeries(state, { ...series, id: newId(state), startDate: tx.date });
    for (const row of state.transactions) {
      if (row.recurringId === series.id && row.date >= tx.date) row.recurringId = later.id;
    }
    series.endDate = shiftDays(tx.date, -1);
    state.series.push(later);
    series = later;
  }
  assign(series, { description, amount, category, accountId });
  propagate(state, series.id, { description, amount, category, accountId });
}

function deleteSeries({ state, params, query }: Request) {
  const rows = state.transactions.filter((tx) => tx.recurringId === params.id);
  if (query.deleteOccurrences === "true") {
    removeTransactions(
      state,
      rows.map((tx) => tx.id),
    );
  }
  rows.forEach((tx) => (tx.recurringId = null));
  return { ...remove(state.series, params.id!), detached: rows.length };
}

/** Makes a series out of bookings that already happened. */
function seriesFrom(
  state: DemoState,
  rows: Transaction[],
  data: Parameters<typeof newSeries>[1],
): RecurringTemplate {
  const last = rows
    .map((tx) => tx.date)
    .sort()
    .at(-1);
  const generateFrom = last ? shiftDays(last, 1) : null;
  const series = newSeries(state, { ...data, generateFrom });
  state.series.push(series);
  rows.forEach((tx) => (tx.recurringId = series.id));
  return series;
}

function convert({ state, body }: Request) {
  const { transactionId, additionalTransactionIds = [] } = body as {
    transactionId: Id;
    additionalTransactionIds?: Id[];
  };
  const { type } = find(state.transactions, transactionId);
  const series = parse(schemas.createRecurringBody, { ...(body as object), type });
  const rows = withIds([transactionId], additionalTransactionIds).map((id) =>
    find(state.transactions, id),
  );
  const data = seriesFrom(state, rows, series as Parameters<typeof newSeries>[1]);
  return { data, attached: rows.length - 1 };
}

function mergeSeries({ state, params, body }: Request) {
  const source = find(state.series, params.id!);
  const keep = find(state.series, parse(schemas.mergeRecurringBody, body).targetId);
  const rowsOf = (id: Id) => state.transactions.filter((tx) => tx.recurringId === id);
  const plan = planMerge(
    rowsOf(keep.id),
    rowsOf(source.id),
    toleranceDays(keep, keep.toleranceDays),
  );
  plan.move.forEach((id) => (find(state.transactions, id).recurringId = keep.id));
  plan.detach.forEach((id) => (find(state.transactions, id).recurringId = null));
  removeTransactions(state, plan.remove);
  keep.aliases = withAliases(keep.description, keep.aliases, [
    source.description,
    ...source.aliases,
  ]);
  remove(state.series, source.id);
  return { data: keep, moved: plan.move.length, removed: plan.remove.length };
}

function suggestions(state: DemoState) {
  const now = today();
  const rows = load(state, { endDate: now }).counted.filter((tx) => !tx.recurringId);
  return detectRecurring(rows, { today: now, series: state.series, dismissed: state.dismissed });
}

function acceptSuggestion({ state, body }: Request) {
  const { id, ...overrides } = parse(schemas.acceptSuggestionBody, body);
  const found = find(suggestions(state), id);
  const { type, description, amount, category, frequency, interval, anchorDay, accountId } = found;
  const rows = found.transactionIds.map((rowId) => find(state.transactions, rowId));
  const base = { type, description, amount, category, frequency, interval, anchorDay, accountId };
  const data = seriesFrom(state, rows, { ...base, ...overrides, startDate: found.firstDate });
  return { data, attached: rows.length };
}

// ------------------------------------------------------------------ budgets

function changeBudget(state: DemoState, id: Id, changes: Partial<Budget>) {
  return { data: assign(find(state.budgets, id), changes) };
}

function countBookings(state: DemoState, id: Id, ids: Id[]) {
  const budget = find(state.budgets, id);
  return changeBudget(state, id, {
    transactionIds: withIds(budget.transactionIds, ids),
    excludedIds: withoutIds(budget.excludedIds, ids),
  });
}

function leaveOutBookings(state: DemoState, id: Id, ids: Id[]) {
  const budget = find(state.budgets, id);
  return changeBudget(state, id, {
    transactionIds: withoutIds(budget.transactionIds, ids),
    excludedIds: withIds(budget.excludedIds, ids),
  });
}

function countPart({ state, params, body }: Request) {
  const { amount } = parse(schemas.budgetAmountBody, body);
  const tx = find(state.transactions, params.transactionId!);
  const { [tx.id]: _old, ...amounts } = find(state.budgets, params.id!).amounts;
  if (amount !== null && amount < tx.amount) amounts[tx.id] = amount;
  return changeBudget(state, params.id!, { amounts });
}

function updateItem({ state, params, body }: Request) {
  const changes = parse(schemas.updateBudgetItemBody, body);
  // A booking that paid for an item counts for the budget too.
  if (changes.transactionIds?.length) countBookings(state, params.id!, changes.transactionIds);
  return { data: assign(find(state.budgetItems, params.itemId!), changes) };
}

// ----------------------------------------------------------------------- AI

function describeAi(settings: TrackerSettings): ActiveAi {
  const model = settings.aiModel ?? demoModel;
  return {
    provider: "litellm",
    model,
    keySource: settings.hasApiKey ? "tracker" : "server",
    hasFallback: false,
    serverDefaults: { litellm: true, jev: false, litellmModel: demoModel, jevModel: demoModel },
  };
}

const demoModel = "demo-model";

const withAi = (state: DemoState) => ({
  data: { ...state.settings, active: describeAi(state.settings) },
});

function updateSettings({ state, body }: Request) {
  const input = parse(schemas.updateTrackerSettingsBody, body);
  const { aiApiKey, removeApiKey, jevApiKey, removeJevKey, ...changes } = input;
  // Only what the settings show of a key is kept, never the key.
  if (aiApiKey) assign(state.settings, { hasApiKey: true, apiKeyHint: aiApiKey.slice(-4) });
  if (removeApiKey) assign(state.settings, { hasApiKey: false, apiKeyHint: null });
  if (jevApiKey) assign(state.settings, { hasJevKey: true, jevKeyHint: jevApiKey.slice(-4) });
  if (removeJevKey) assign(state.settings, { hasJevKey: false, jevKeyHint: null });
  assign(state.settings, changes);
  return withAi(state);
}

/** Files a booking by the rules it was taught, then by keywords. */
function categorize(state: DemoState, tx: Transaction): CategorizationResult {
  const key = merchantKey(tx.description);
  const rule = state.rules.find((r) => r.type === tx.type && r.merchantKey === key);
  const guess = suggestCategory(tx.description, tx.type === "income");
  const category = rule?.category ?? guess ?? tx.category;
  Object.assign(tx, {
    category,
    categorySource: rule ? "manual" : "ai",
    categoryStatus: rule ? "confirmed" : "suggested",
  });
  const { merchant, categorySource, categoryStatus } = present(state, tx);
  return {
    id: tx.id,
    category,
    categorySource,
    categoryStatus: categoryStatus!,
    source: rule ? "rule" : "ai",
    confidence: rule ? 1 : 0.86,
    reason: "",
    merchantName: merchant?.name ?? null,
    merchantDomain: null,
  };
}

function categorizeAll({ state, body }: Request) {
  const { fresh } = parse(schemas.categorizeAllBody, body);
  const rows = load(state).counted;
  const open = rows.filter((tx) => fresh || tx.categoryStatus !== "confirmed");
  const results = open.map((tx) => {
    const row = find(state.transactions, tx.id);
    return { before: tx.category, ...categorize(state, row) };
  });
  const by = (source: string) => results.filter((r) => r.source === source).length;
  return {
    data: {
      processed: rows.length,
      updated: results.filter((r) => r.before !== r.category).length,
      skipped: rows.length - open.length,
      needsReview: 0,
      bySource: { rule: by("rule"), history: 0, ai: by("ai"), brand: 0, keyword: 0, fallback: 0 },
      aiStatus: "ok",
    },
  };
}

function applySimilar({ state, body }: Request) {
  const { transactionId, dryRun } = parse(schemas.applySimilarBody, body);
  const { id, type, category, description } = find(state.transactions, transactionId);
  const key = merchantKey(description);
  const rows = state.transactions.filter(
    (tx) =>
      tx.id !== id &&
      tx.type === type &&
      tx.categoryStatus !== "confirmed" &&
      merchantKey(tx.description) === key,
  );
  if (!dryRun) setCategory(state, rows, category);
  const ids = rows.map((tx) => tx.id);
  return { data: { merchantKey: key, category, count: ids.length, ids, dryRun } };
}

function openGroups({ state }: Request) {
  const groups = new Map<string, OpenGroup>();
  for (const tx of load(state).counted.filter(isOpen)) {
    const key = `${tx.type}:${merchantKey(tx.description) || tx.description}`;
    const { type, description, category } = tx;
    const group = groups.get(key) ?? {
      key,
      type,
      name: description,
      count: 0,
      total: 0,
      samples: [description],
      category,
      ids: [],
    };
    group.count += 1;
    group.total = Math.round((group.total + tx.amount) * 100) / 100;
    group.ids.push(tx.id);
    groups.set(key, group);
  }
  return { data: [...groups.values()].sort((a, b) => b.count - a.count || b.total - a.total) };
}

/** A believable month of AI decisions: a few a week, most of them kept. */
function aiStats({ query }: Request) {
  const { days } = parse(schemas.aiStatsQuery, query);
  const series = Array.from({ length: Math.floor(days / 3) }, (_, i) => {
    const total = 3 + (i % 4);
    const correct = total - (i % 3 === 0 ? 1 : 0);
    return {
      date: shiftDays(today(), 3 * i - days + 3),
      total,
      correct,
      accuracy: Math.round((correct / total) * 1000) / 10,
      averageConfidence: 0.84 + (i % 5) / 50,
    };
  });
  const sum = (key: "total" | "correct") => series.reduce((n, point) => n + point[key], 0);
  const total = sum("total");
  const correct = sum("correct");
  const accuracy = total ? Math.round((correct / total) * 1000) / 10 : 0;
  return {
    data: {
      series,
      summary: { total, correct, corrected: total - correct, accuracy, averageConfidence: 0.88 },
      bySource: { ai: total, rule: 12, history: 31, keyword: 6 },
    },
  };
}

// ---------------------------------------------------------------- bank sync

const findBankAccount = (state: DemoState, id: Id) =>
  find(
    state.bank.flatMap((c) => c.accounts),
    id,
  );

/** "Syncs" the linked accounts: the bank has one new booking each time. */
function sync(state: DemoState, connectionId: Id, onlyAccountId?: Id) {
  const connection = find(state.bank, connectionId);
  const now = new Date().toISOString();
  const linked = connection.accounts.filter(
    (a) => a.syncEnabled && a.accountId && (!onlyAccountId || a.id === onlyAccountId),
  );
  const accounts = linked.map((account, index): BankSyncResult => {
    const created = index === 0 ? 1 : 0;
    if (created) {
      const [source] = state.transactions.filter((tx) => tx.category === "food");
      const description = source?.description ?? account.name;
      state.transactions.push(
        newTransaction(state, {
          type: "expense",
          description,
          amount: 12.4,
          category: "food",
          date: today(),
          accountId: account.accountId,
          categorySource: "ai",
          categoryStatus: "suggested",
          reconciled: true,
          synced: true,
        }),
      );
    }
    assign(account, { lastSynced: now, lastBookingDate: today() });
    return {
      bankAccountId: account.id,
      name: account.name,
      fetched: 4,
      alreadyImported: 4 - created,
      matched: 0,
      created,
    };
  });
  connection.lastSynced = now;
  return { status: "ok", accounts };
}

function updateBankAccount({ state, params, body }: Request) {
  const { createAccountName, customName, accountId, ...changes } = parse(
    schemas.updateBankAccountBody,
    body,
  );
  const account = findBankAccount(state, params.id!);
  const wasSyncing = account.syncEnabled && Boolean(account.accountId);
  if (createAccountName) {
    const created = { id: newId(state), name: createAccountName, iban: account.iban };
    state.accounts.push(created);
    assign(account, { accountId: created.id, syncEnabled: true });
  } else if (accountId !== undefined) {
    assign(account, { accountId, syncEnabled: Boolean(accountId) });
  }
  if (customName !== undefined) {
    assign(account, { customName: customName || null, name: customName || account.bankName });
  }
  assign(account, changes);
  const isNew = !wasSyncing && account.syncEnabled && Boolean(account.accountId);
  return {
    data: { account, sync: isNew ? sync(state, account.connectionId, account.id) : null },
  };
}

// ------------------------------------------------------------------- routes

/** `:name` in a path matches one segment. The first match wins. */
export const routes: Record<string, Handler> = {
  "GET /trackers": () => ({
    data: [{ id: DEMO_TRACKER_ID, name: t("My Tracker"), role: "owner" }],
    currentTrackerId: DEMO_TRACKER_ID,
  }),
  "POST /trackers/:id/switch": () => ({ success: true }),
  "GET /trackers/:id/members": ({ state }) => ({
    data: { members: state.members, invitations: state.invitations, isOwner: true },
  }),
  "DELETE /trackers/:id/members": ({ state, query }) => {
    state.members = state.members.filter((m) => m.userId !== query.userId || m.role === "owner");
    return { success: true };
  },
  "GET /invitations": () => ({ data: [] }),
  "DELETE /invitations/:id": ({ state, params }) => remove(state.invitations, params.id!),

  "GET /account/deletion": ({ state }) => {
    const successor = state.members.find((m) => m.role !== "owner");
    const name = t("My Tracker");
    return successor
      ? { data: { deleted: [], kept: [{ name, newOwner: successor.name || successor.email }] } }
      : { data: { deleted: [name], kept: [] } };
  },
  // Any password will do: the demo has none. The next start is a fresh one.
  "POST /account/deletion": ({ state, body }) => {
    parse(schemas.deleteAccountBody, body);
    Object.assign(state, createDemoState());
    return { success: true };
  },

  "GET /accounts": ({ state }) => ({ data: state.accounts }),
  "POST /accounts": ({ state, body }) => {
    const { name, iban } = parse(schemas.createAccountBody, body);
    const account = { id: newId(state), name, iban: iban || null };
    state.accounts.push(account);
    return { data: account };
  },
  "PATCH /accounts/:id": ({ state, params, body }) => {
    const { name, iban } = parse(schemas.updateAccountBody, body);
    const changes = { name, iban: iban === undefined ? undefined : iban || null };
    return { data: assign(find(state.accounts, params.id!), changes) };
  },
  "DELETE /accounts/:id": ({ state, params }) => {
    if (state.accounts.length <= 1)
      throw new DemoError(400, t("A tracker must keep at least one account"));
    const linked = [
      ...state.transactions,
      ...state.series,
      ...state.bank.flatMap((c) => c.accounts),
    ];
    linked.filter((l) => l.accountId === params.id).forEach((l) => (l.accountId = null));
    return remove(state.accounts, params.id!);
  },
  "GET /categories": ({ state, query }) => ({
    data: state.categories.filter((c) => !query.type || c.type === query.type),
  }),
  "POST /categories": ({ state, body }) => {
    const { name, type, emoji } = parse(schemas.createCategoryBody, body);
    if (state.categories.some((c) => c.type === type && c.name === name))
      throw new DemoError(409, t("That category already exists"));
    const category = { id: newId(state), name, type, emoji: emoji || getCategoryEmoji(name) };
    state.categories.push(category);
    return { data: category };
  },

  "GET /summary": ({ state, query }) => {
    const q = parse(schemas.summaryQuery, query);
    const total = (period: typeof q) => {
      const { counted, pairs } = loadCounted(state, period);
      return summarizeRows(counted, pairs);
    };
    if (q.compare !== "previous" || !q.startDate || !q.endDate) return { data: total(q) };
    const length = daysBetween(q.startDate, q.endDate) + 1;
    const startDate = shiftDays(q.startDate, -length);
    const endDate = shiftDays(q.startDate, -1);
    const previous = total({ ...q, startDate, endDate });
    return { data: total(q), previous: { ...previous, startDate, endDate } };
  },
  "GET /statistics": ({ state, query }) => {
    const q = parse(schemas.statisticsQuery, query);
    return { data: buildStatistics(loadCounted(state, q).counted, q.granularity) };
  },
  "GET /statistics/by-category": ({ state, query }) => {
    const q = parse(schemas.periodQuery, query);
    return { data: totalsByCategory(loadCounted(state, q).counted) };
  },
  "GET /statistics/category": ({ state, query }) => {
    const q = parse(schemas.categoryDetailQuery, query);
    return { data: buildCategoryDetail(loadCounted(state, q).counted, q.category) };
  },

  "GET /transactions": listTransactions,
  "POST /transactions": ({ state, body }) => {
    const tx = newTransaction(state, parse(schemas.createTransactionBody, body) as Transaction);
    state.transactions.push(tx);
    return { data: present(state, tx) };
  },
  "POST /transactions/bulk": runBulk,
  "GET /transactions/:id": ({ state, params }) => ({
    data: present(state, find(state.transactions, params.id!)),
  }),
  "PATCH /transactions/:id": updateTransaction,
  "DELETE /transactions/:id": deleteTransaction,
  "DELETE /transfer-links/:id": ({ state, params }) => {
    find(state.transferLinks, params.id!).status = "unlinked";
    return { success: true };
  },
  "POST /transfer-links": ({ state, body }) => {
    const link = body as { expenseId: Id; incomeId: Id; confidence: number };
    const data = { ...link, id: newId(state), matchedBy: "manual", status: "active" } as const;
    state.transferLinks.push(data);
    return { data };
  },

  "GET /recurring": ({ state, query }) => ({
    data: state.series.filter((s) => !query.type || s.type === query.type).reverse(),
  }),
  "POST /recurring": ({ state, body }) => {
    const data = parse(schemas.createRecurringBody, body) as Parameters<typeof newSeries>[1];
    const series = newSeries(state, data);
    state.series.push(series);
    return { data: series };
  },
  "GET /recurring/upcoming": ({ state, query }) => ({
    data: upcoming(state, parse(schemas.upcomingQuery, query).days),
  }),
  "GET /recurring/suggestions": ({ state }) => ({ data: suggestions(state) }),
  "POST /recurring/suggestions/accept": acceptSuggestion,
  "POST /recurring/suggestions/dismiss": ({ state, body }) => {
    state.dismissed.push(parse(schemas.dismissSuggestionBody, body));
    return { success: true };
  },
  "POST /recurring/detect-similar": ({ state, body }) => {
    const { transactionId } = body as { transactionId: Id };
    const source = find(state.transactions, transactionId);
    const similar = similarTo(state, source).map((tx) => present(state, tx));
    return { data: { source: present(state, source), similar } };
  },
  "POST /recurring/search-transactions": ({ state, body }) => {
    const { query, type } = body as { query: string; type?: string };
    const wanted = query.toLowerCase();
    const found = state.transactions.filter(
      (tx) => (!type || tx.type === type) && tx.description.toLowerCase().includes(wanted),
    );
    return { data: found.reverse().slice(0, 20) };
  },
  "POST /recurring/convert": convert,
  "GET /recurring/:id": ({ state, params }) => ({
    data: {
      series: find(state.series, params.id!),
      occurrences: state.transactions.filter((tx) => tx.recurringId === params.id),
    },
  }),
  "PUT /recurring/:id": updateSeries,
  "DELETE /recurring/:id": deleteSeries,
  "POST /recurring/:id/merge": mergeSeries,
  "POST /recurring/:id/assign": ({ state, params, body }) => {
    const { transactionId } = parse(schemas.assignRecurringBody, body);
    find(state.transactions, transactionId).recurringId = find(state.series, params.id!).id;
    return { success: true, replaced: 0 };
  },

  "GET /trips": ({ state }) => ({ data: state.trips }),
  "POST /trips": ({ state, body }) => {
    const { title, ...rest } = parse(schemas.createTripBody, body);
    const trip: Trip = {
      id: newId(state),
      title,
      description: rest.description ?? null,
      coverPhotoUrl: rest.coverPhotoUrl ?? null,
      startDate: rest.startDate ?? null,
      endDate: rest.endDate ?? null,
      transactionIds: [],
    };
    state.trips.push(trip);
    return { data: trip };
  },
  "GET /trips/totals": ({ state }) => ({ data: totalsOfTrips(state.trips, state.transactions) }),
  "GET /trips/:id": ({ state, params }) => {
    const trip = find(state.trips, params.id!);
    const rows = state.transactions.filter((tx) => trip.transactionIds.includes(tx.id));
    return { data: { trip, transactions: rows.map((tx) => present(state, tx)) } };
  },
  "PATCH /trips/:id": ({ state, params, body }) => ({
    data: assign(find(state.trips, params.id!), parse(schemas.updateTripBody, body)),
  }),
  "DELETE /trips/:id": ({ state, params }) => remove(state.trips, params.id!),
  "POST /trips/:id/transactions": ({ state, params, body }) => {
    const { transactionIds } = parse(schemas.tripTransactionsBody, body);
    const trip = find(state.trips, params.id!);
    return {
      data: assign(trip, { transactionIds: withIds(trip.transactionIds, transactionIds) }),
    };
  },
  "DELETE /trips/:id/transactions": ({ state, params, body }) => {
    const { transactionIds } = parse(schemas.tripTransactionsBody, body);
    const trip = find(state.trips, params.id!);
    return {
      data: assign(trip, { transactionIds: withoutIds(trip.transactionIds, transactionIds) }),
    };
  },

  "GET /budgets": ({ state }) => ({ data: evaluateBudgets(state).map((e) => e.summary) }),
  "POST /budgets": ({ state, body }) => {
    const input = parse(schemas.createBudgetBody, body);
    const budget: Budget = {
      ...input,
      id: newId(state),
      emoji: input.emoji ?? null,
      startDate: input.startDate ?? null,
      endDate: input.endDate ?? null,
      transactionIds: [],
      excludedIds: [],
      amounts: {},
    };
    state.budgets.push(budget);
    return { data: budget };
  },
  "GET /budgets/check": ({ state, query }) => {
    const { transactionId } = parse(schemas.budgetCheckQuery, query);
    const tx = present(state, find(state.transactions, transactionId));
    return { data: checkBooking(evaluateBudgets(state), tx, today()) };
  },
  "GET /budgets/pending": ({ state }) => ({
    data: pendingBookings(evaluateBudgets(state), today()),
  }),
  "GET /budgets/:id": ({ state, params }) => {
    const budget = find(state.budgets, params.id!);
    const { summary, counted } = evaluateBudgets(state)[state.budgets.indexOf(budget)]!;
    const items = state.budgetItems.filter((item) => item.budgetId === budget.id);
    return { data: { ...summary, items, transactions: counted } };
  },
  "PATCH /budgets/:id": ({ state, params, body }) =>
    changeBudget(state, params.id!, parse(schemas.updateBudgetBody, body)),
  "DELETE /budgets/:id": ({ state, params }) => {
    state.budgetItems = state.budgetItems.filter((item) => item.budgetId !== params.id);
    return remove(state.budgets, params.id!);
  },
  "POST /budgets/:id/transactions": ({ state, params, body }) =>
    countBookings(state, params.id!, parse(schemas.budgetTransactionsBody, body).transactionIds),
  "DELETE /budgets/:id/transactions": ({ state, params, body }) =>
    leaveOutBookings(state, params.id!, parse(schemas.budgetTransactionsBody, body).transactionIds),
  "PUT /budgets/:id/transactions/:transactionId": countPart,
  "POST /budgets/:id/items": ({ state, params, body }) => {
    const input = parse(schemas.createBudgetItemBody, body);
    const item = {
      ...input,
      id: newId(state),
      budgetId: params.id!,
      note: input.note ?? null,
      done: false,
      transactionIds: [],
      surpriseUntil: input.surpriseUntil ?? null,
      isHidden: false,
      isMine: true,
    };
    state.budgetItems.push(item);
    return { data: item };
  },
  "PATCH /budgets/:id/items/:itemId": updateItem,
  "DELETE /budgets/:id/items/:itemId": ({ state, params }) =>
    remove(state.budgetItems, params.itemId!),

  "GET /tracker-settings": ({ state }) => withAi(state),
  "PATCH /tracker-settings": updateSettings,
  "GET /tracker-settings/:id/ai-stats": aiStats,
  "GET /models": () => ({ data: { models: [demoModel], error: null } }),
  "POST /ai/test-connection": () => {
    const message = tn(
      "Connected. {count} model available.",
      "Connected. {count} models available.",
      1,
    );
    return { data: { ok: true, latencyMs: 120, message } };
  },
  "GET /ai/open-groups": openGroups,
  "GET /ai/rules": ({ state }) => ({ data: state.rules }),
  "DELETE /ai/rules/:id": ({ state, params }) => remove(state.rules, params.id!),
  "POST /ai/accept": ({ state, body }) => {
    const { transactionIds } = parse(schemas.acceptCategoriesBody, body);
    const results = transactionIds.map((id) => {
      const tx = find(state.transactions, id);
      return setCategory(state, [tx], tx.category);
    });
    return { data: { confirmed: transactionIds, rules: results.flatMap((r) => r.rules) } };
  },
  "POST /ai/categorize": ({ state, body }) => {
    const { transactionIds } = parse(schemas.categorizeBody, body);
    const results = transactionIds.map((id) => categorize(state, find(state.transactions, id)));
    return { data: { results, aiStatus: "ok" } };
  },
  "POST /ai/categorize-all": categorizeAll,
  "POST /ai/apply-similar": applySimilar,

  "GET /bank/connections": ({ state }) => ({ configured: true, data: state.bank }),
  "GET /bank/banks": ({ state }) => ({
    data: state.bank.map(({ bankName, country }) => ({
      name: bankName,
      country,
      logo: null,
      maxConsentDays: 90,
      beta: false,
    })),
  }),
  "POST /bank/connections/:id/sync": ({ state, params }) => ({ data: sync(state, params.id!) }),
  "DELETE /bank/connections/:id": ({ state, params }) => remove(state.bank, params.id!),
  "PATCH /bank/accounts/:id": updateBankAccount,

  "GET /support/status": () => ({ enabled: true }),
  "GET /support/messages": ({ state }) => ({ data: state.support }),
  "POST /support/messages": ({ state, body }) => {
    const { text } = parse(schemas.supportMessageBody, body);
    const add = (message: Pick<SupportMessage, "text" | "isFromTeam" | "author">) =>
      state.support.push({ id: state.nextId++, sentAt: new Date().toISOString(), ...message });
    add({ text, isFromTeam: false, author: null });
    const answer = t("This is the demo, so your message stays on this device.");
    add({ text: answer, isFromTeam: true, author: "Carrot Tracker" });
    return { data: state.support };
  },

  "GET /api-tokens": ({ state }) => ({ data: state.tokens }),
  "POST /api-tokens": ({ state, body }) => {
    const { name } = parse(schemas.createApiTokenBody, body);
    const created = new Date().toISOString();
    const token = {
      id: newId(state),
      name,
      trackerId: DEMO_TRACKER_ID,
      prefix: "ct_demo",
      lastUsed: null,
      created,
    };
    state.tokens.push(token);
    return { data: { token, secret: "ct_demo_this_token_opens_nothing" } };
  },
  "DELETE /api-tokens/:id": ({ state, params }) => remove(state.tokens, params.id!),

  "GET /admin/backfill-merchants": ({ state }) => {
    const total = state.transactions.length;
    return { data: { total, remaining: 0, done: total } };
  },
  "POST /admin/backfill-merchants": ({ state }) => ({
    data: {
      processed: state.transactions.length,
      updated: 0,
      failed: 0,
      newMerchants: 0,
      logosFetched: 0,
      remaining: 0,
      isComplete: true,
      errors: [],
      merchants: new Set(state.transactions.map((tx) => merchantKey(tx.description))).size,
      rowsWithBrand: 0,
      rowsWithLogo: 0,
      aiLookups: 0,
    },
  }),
  "POST /admin/clear-data": ({ state }) => {
    const data = {
      transactionsDeleted: state.transactions.length,
      seriesDeleted: state.series.length,
    };
    removeTransactions(
      state,
      state.transactions.map((tx) => tx.id),
    );
    state.series = [];
    return { data };
  },

  "POST /statements/upload": ({ state }) => ({ data: sampleStatement(state) }),
  "POST /statements/accept-matches": ({ state, body }) => {
    const { matches } = body as {
      matches: { transactionId: Id; amount: number; date: string }[];
    };
    for (const { transactionId, amount, date } of matches) {
      assign(find(state.transactions, transactionId), { amount, date, reconciled: true });
    }
    return { data: { updated: matches.length } };
  },
  "POST /statements/add-new": ({ state, body }) => {
    const { transactions, accountId } = parse(schemas.addStatementRowsBody, body);
    for (const row of transactions) {
      state.transactions.push(
        newTransaction(state, { ...row, accountId: accountId ?? null, reconciled: true }),
      );
    }
    return { data: { created: transactions.length, skipped: 0, skippedDuplicates: 0 } };
  },
};

/** Runs the route for a call, after booking the series payments that came due. */
export function answer(method: string, path: string, request: Omit<Request, "params">): unknown {
  materialize(request.state);
  const segments = path.split("/");
  for (const [route, handler] of Object.entries(routes)) {
    const [routeMethod, pattern] = route.split(" ") as [string, string];
    const parts = pattern.split("/");
    if (routeMethod !== method || parts.length !== segments.length) continue;
    if (!parts.every((part, i) => part.startsWith(":") || part === segments[i])) continue;
    const params = Object.fromEntries(
      parts.flatMap((part, i) => (part.startsWith(":") ? [[part.slice(1), segments[i]!]] : [])),
    );
    return handler({ ...request, params });
  }
  throw notAvailable();
}
