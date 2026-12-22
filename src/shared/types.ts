/**
 * Wire types: the shapes that cross the /api boundary.
 *
 * Imported by both the API routes and the React islands, so there is one
 * definition per concept instead of the same interface re-declared in each
 * component. Nothing here may import from `@/server`.
 *
 * Ids are PocketBase record ids: 15-character strings, never numbers.
 */

export type Id = string;

/** `YYYY-MM-DD`. Dates are date-only end to end; there are no timestamps in
 *  transaction or template dates. */
export type DateString = string;

export type TransactionType = "expense" | "income";
/**
 * Who chose a transaction's category: `manual` the user (directly or through a
 * rule they taught), `ai` the model, `merchant` this tracker's history for the
 * merchant or the curated brand table, `keyword` keywords or the "other"
 * fallback. The finer pipeline source is in the categorization log.
 */
export type CategorySource = "ai" | "keyword" | "merchant" | "manual";
export type Frequency = "daily" | "weekly" | "monthly" | "yearly";
export type TrackerRole = "owner" | "member";
export type InvitationStatus = "pending" | "accepted" | "declined" | "expired";

export interface AuthUser {
  id: Id;
  email: string;
  name: string | null;
  verified: boolean;
}

export interface Tracker {
  id: Id;
  name: string;
  role: TrackerRole;
}

export interface Account {
  id: Id;
  name: string;
  iban: string | null;
}

export interface Category {
  id: Id;
  name: string;
  type: TransactionType;
  emoji: string;
}

export interface MerchantSummary {
  id: Id;
  name: string;
  domain: string | null;
  logoUrl: string | null;
}

export interface Transaction {
  id: Id;
  type: TransactionType;
  description: string;
  /** Positive magnitude. Direction is carried by `type`, not by the sign. */
  amount: number;
  category: string;
  categorySource: CategorySource;
  date: DateString;
  reconciled: boolean;
  accountId: Id | null;
  accountName: string | null;
  /** Set when this row belongs to a recurring series. */
  recurringId: Id | null;
  /** Came from bank sync (carries the bank's id). Optional for older fixtures. */
  synced?: boolean;
  /**
   * Created by a recurring series on its due date and not yet confirmed by a
   * bank or statement booking. A booking that arrives merges into it.
   */
  generated?: boolean;
  merchant: MerchantSummary | null;
  /** The bank's remittance text for a synced booking (max 500 chars). */
  remittance?: string | null;
  /** Whether the category needs the user's attention. See `CategoryStatus`. */
  categoryStatus?: CategoryStatus;
  /** Reveal day of a surprise; until then only the booker sees what was bought. */
  surpriseUntil?: DateString | null;
  /** What was bought is withheld from this viewer for now. */
  isHidden?: boolean;
  /** The viewer booked it, so only they may make it a surprise. */
  isMine?: boolean;
  created: string;
  updated: string;
  /** Present only when the tracker has AI categorization enabled. */
  ai?: {
    confidence: number | null;
    category: string | null;
    reason: string | null;
  };
}

export interface RecurringTemplate {
  id: Id;
  type: TransactionType;
  description: string;
  amount: number;
  category: string;
  frequency: Frequency;
  startDate: DateString;
  endDate: DateString | null;
  excludedDates: DateString[];
  accountId: Id | null;
  /** Multiplies `frequency`: weekly x2 is biweekly, monthly x3 quarterly. */
  interval: number;
  /** Day of month aimed for (monthly/yearly); past month end means its last day. null: the start date's day. */
  anchorDay: number | null;
  weekendRoll: WeekendRoll;
  /** How many days off the due date a booking may land. null: the default (5, capped below half a period). */
  toleranceDays: number | null;
  /** How far a booking's amount may differ. null: learned from history, at least max(10%, 2 EUR). */
  amountTolerance: number | null;
  /** No occurrence before this date is generated (history recorded by real rows). */
  generateFrom: DateString | null;
  /** Other payee names this series goes by, e.g. of a series merged into it. */
  aliases: string[];
}

export type WeekendRoll = "none" | "following" | "preceding";

/**
 * The dashboard totals for a period.
 *
 * Defined here rather than shaped ad hoc in the route, because the summary
 * cards read these field names directly: an unshared shape let the route and
 * the component drift apart silently, every card reading `undefined`.
 */
export interface Summary {
  totalIncome: number;
  totalExpenses: number;
  /** Money moved between the user's own accounts, excluded from the totals. */
  transferAmount: number;
  balance: number;
  transactionCount: number;
}

/** One bucket of a statistics series: a day or a month, and its total. */
export interface CostPoint {
  date: string;
  amount: number;
}

export interface CostCategory {
  expenses: CostPoint[];
  income: CostPoint[];
}

/**
 * The statistics page, which separates recurring cost from one-off cost.
 *
 * "Static" is anything generated by a recurring series, "dynamic" everything
 * else. Defined here so the page and the route cannot describe the split
 * differently, as they did while the route answered an unrelated shape.
 */
export interface Statistics {
  static: CostCategory;
  dynamic: CostCategory;
  granularity: "days" | "months";
}

/** A matched pair of transactions moving money between two own accounts. */
export interface TransferPair {
  linkId: Id | null;
  expenseId: Id;
  incomeId: Id;
  amount: number;
  fromAccountId: Id | null;
  toAccountId: Id | null;
  fromAccountName: string | null;
  toAccountName: string | null;
  confidence: number;
  matchedBy: "auto" | "manual";
  expenseDate: DateString;
  incomeDate: DateString;
  expenseDescription: string;
  incomeDescription: string;
  category: string;
}

export interface Trip {
  id: Id;
  title: string;
  description: string | null;
  coverPhotoUrl: string | null;
  startDate: DateString | null;
  endDate: DateString | null;
  transactionIds: Id[];
}

export interface Invitation {
  id: Id;
  trackerId: Id;
  trackerName: string;
  invitedEmail: string;
  status: InvitationStatus;
  expiresAt: string;
  /** When the email last went out; resending is throttled on this. */
  lastSentAt?: string | null;
}

export interface TrackerMember {
  userId: Id;
  email: string;
  name: string | null;
  role: TrackerRole;
  joined: string;
}

/** What deleting the account does to the user's trackers, by name. */
export interface AccountDeletionPreview {
  /** Only the user belongs to these. */
  deleted: string[];
  /** Shared ones; `newOwner` is set when the user owns it now. */
  kept: { name: string; newOwner: string | null }[];
}

/** Tracker settings as sent to the client. The AI key is never included; only
 *  whether one is stored. */
/** Which model answers AI categorization first; set by the server environment. */
export type AiProvider = "jev" | "litellm";

/** What the owner picked. `auto`: Jev when a Jev key is available, else LiteLLM. */
export type AiProviderChoice = "auto" | AiProvider;

/** Whose key a provider runs with. */
export type AiKeySource = "tracker" | "server";

/** Which AI answers this tracker's categorization, as the settings card shows it. */
export interface ActiveAi {
  /** Answers first; null when neither provider can run. */
  provider: AiProvider | null;
  model: string | null;
  keySource: AiKeySource | null;
  /** LiteLLM answers the rows Jev could not. */
  hasFallback: boolean;
  /** What the server environment provides on its own. */
  serverDefaults: { litellm: boolean; jev: boolean; litellmModel: string | null; jevModel: string };
}

export interface TrackerSettings {
  aiEnabled: boolean;
  aiProvider: AiProviderChoice;
  aiModel: string | null;
  aiCustomPrompt: string | null;
  aiBaseUrl: string | null;
  /** The keys themselves never leave the server: only whether one is set and its last four characters. */
  hasApiKey: boolean;
  apiKeyHint: string | null;
  jevModel: string | null;
  hasJevKey: boolean;
  jevKeyHint: string | null;
  /** Set by the API routes from the settings and the server environment. */
  active?: ActiveAi;
}

/** GET /api/models: what the provider lists, or why it could not. */
export interface ModelList {
  models: string[];
  error: string | null;
}

/** POST /api/ai/test-connection. */
export interface ConnectionTest {
  ok: boolean;
  latencyMs: number | null;
  message: string;
}

/** A personal access token for the MCP endpoint. The secret itself is never
 *  sent again after creation; `prefix` is enough to tell tokens apart. */
export interface ApiToken {
  id: Id;
  name: string;
  trackerId: Id;
  prefix: string;
  lastUsed: string | null;
  created: string;
}

export type BankConnectionStatus = "pending" | "active" | "expired" | "revoked" | "error";

/** An account a bank exposed under a connection, and where its bookings go. */
export interface BankAccount {
  id: Id;
  connectionId: Id;
  /** What to call it: the user's name for it if they set one, else the bank's. */
  name: string;
  /** The bank's own label. */
  bankName: string;
  customName: string | null;
  /** Product, details and account type as the bank reports them. */
  details: string | null;
  iban: string | null;
  currency: string | null;
  /** Last balance read from the bank, and when the bank says it applied. */
  balance: number | null;
  balanceAt: string | null;
  /** The Carrot Tracker account bookings are imported into, if chosen. */
  accountId: Id | null;
  syncEnabled: boolean;
  syncFrom: DateString | null;
  lastBookingDate: DateString | null;
  lastSynced: string | null;
  lastError: string | null;
}

/** One open-banking consent for one bank login. */
export interface BankConnection {
  id: Id;
  bankName: string;
  country: string;
  status: BankConnectionStatus;
  validUntil: string | null;
  lastSynced: string | null;
  lastError: string | null;
  /** Who gave the consent; scheduled syncs run as them. */
  userId: Id;
  accounts: BankAccount[];
}

/** A bank Enable Banking can connect to. */
export interface BankOption {
  name: string;
  country: string;
  logo: string | null;
  maxConsentDays: number | null;
  beta: boolean;
}

/** The outcome of syncing one bank account. */
export interface BankSyncResult {
  bankAccountId: Id;
  name: string;
  fetched: number;
  alreadyImported: number;
  /** Bookings recognised as an existing transaction, e.g. a subscription payment. */
  matched: number;
  created: number;
  /** Set when the bank would not go back as far as asked: the earliest date it did. */
  limitedFrom?: string;
  error?: string;
}

/** Spending in one category over a period. */
export interface CategoryTotal {
  category: string;
  amount: number;
  count: number;
  percentage: number;
}

/** One account or merchant within a category: what went there and how often. */
export interface CategoryShare {
  /** Account or merchant id; null when the bookings carry none. */
  id: Id | null;
  name: string;
  amount: number;
  count: number;
  /** Share of the category's total, 0 to 100. */
  percentage: number;
}

/** One expense category over a period, for the statistics drill-down. */
export interface CategoryDetail {
  category: string;
  total: number;
  count: number;
  /** Share of all expenses in the period, 0 to 100. */
  percentage: number;
  /** Every booking of the category, largest amount first. */
  transactions: Transaction[];
  /** Largest first. */
  accounts: CategoryShare[];
  /** Largest first. Bookings without a merchant are grouped by description. */
  merchants: CategoryShare[];
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  perPage: number;
}

/** Error body returned by every failing API route. */
export interface ApiErrorBody {
  error: string;
  code?: string;
}

// ------------------------------------------------------- backend-core additions

/** What `POST /api/transactions/bulk` can do to a selection. */
export type BulkAction = "delete" | "setCategory" | "setAccount" | "assignTrip";

export interface BulkResult {
  action: BulkAction;
  /** Rows changed (or deleted, or attached to the trip). */
  affected: number;
}

/** `POST /api/statements/add-new`: rows written, and rows already present. */
export interface ImportResult {
  created: number;
  /** Rows skipped because the same booking is already in the account. */
  skipped: number;
  /** Rows skipped by the recurring-occurrence unique index. */
  skippedDuplicates: number;
}

// ------------------------------------------------------ AI categorization
// Owned by the categorization pipeline (src/server/services/ai).

/**
 * - `confirmed`: the user chose the category, or a rule they taught did.
 *   Automatic categorization never touches a confirmed row.
 * - `suggested`: chosen automatically with confidence >= 0.8.
 * - `review`: chosen automatically with low confidence, or the AI failed and
 *   the row fell back to "other". The UI should ask the user.
 *
 * Rows written before the field existed have no status; the server reports
 * them as `confirmed` when `categorySource` is `manual`, else `suggested`.
 */
export type CategoryStatus = "confirmed" | "suggested" | "review";

/**
 * Which layer of the pipeline decided, as recorded in the categorization log.
 * Stored on the transaction as `categorySource`: rule -> manual,
 * history/brand -> merchant, ai -> ai, keyword/fallback -> keyword.
 */
export type DecisionSource = "rule" | "history" | "ai" | "brand" | "keyword" | "fallback";

/**
 * How the AI layer went for one request.
 * `ok`: every row sent to the model got an answer. `partial`: some did not.
 * `failed`: the model was unreachable or answered garbage; rows fell back.
 * `disabled`: AI is switched off for the tracker. `not_configured`: no usable
 * endpoint/key. `skipped`: nothing needed the model.
 */
export type AiStatus = "ok" | "partial" | "failed" | "disabled" | "not_configured" | "skipped";

/** One categorized transaction, as /api/ai/categorize answers it. */
export interface CategorizationResult {
  id: Id;
  category: string;
  categorySource: CategorySource;
  categoryStatus: CategoryStatus;
  source: DecisionSource;
  confidence: number;
  reason: string;
  merchantName: string | null;
  merchantDomain: string | null;
}

export interface CategorizeResponse {
  results: CategorizationResult[];
  aiStatus: AiStatus;
}

/** What POST /api/ai/categorize-all answers. */
export interface CategorizeAllResponse {
  /** Rows the pipeline looked at. */
  processed: number;
  /** Rows whose category, source or status changed. */
  updated: number;
  /** Confirmed rows (unless fresh) and transfer legs, never touched. */
  skipped: number;
  /** Rows left needing review. */
  needsReview: number;
  bySource: Record<DecisionSource, number>;
  aiStatus: AiStatus;
}

/** Similar bookings still filed under "other" or marked for review, sorted out together. */
export interface OpenGroup {
  key: string;
  type: TransactionType;
  /** The merchant's name, or the booking text when no merchant was found. */
  name: string;
  count: number;
  total: number;
  /** Up to three distinct booking texts, to recognise the group. */
  samples: string[];
  /** The category most rows of the group have now. */
  category: string;
  ids: Id[];
}

/** A merchant -> category rule this tracker learned from a correction. */
export interface CategoryRule {
  id: Id;
  type: TransactionType;
  merchantKey: string;
  category: string;
  updated: string;
}

/** What learning from a correction did. */
export interface CorrectionResult {
  /** Rows now confirmed with the category. */
  confirmed: Id[];
  /** Merchant keys a rule was created or updated for. */
  rules: string[];
}

/** POST /api/ai/apply-similar: rows of the same merchant that took the rule. */
export interface ApplySimilarResponse {
  merchantKey: string;
  category: string;
  count: number;
  ids: Id[];
  /** True when nothing was written (preview). */
  dryRun: boolean;
}

/** GET /api/admin/backfill-merchants */
export interface MerchantBackfillStatus {
  total: number;
  remaining: number;
  done: number;
}

/** POST /api/admin/backfill-merchants */
export interface MerchantBackfillResult {
  processed: number;
  /** Rows whose merchant link was set or changed. */
  updated: number;
  failed: number;
  newMerchants: number;
  logosFetched: number;
  remaining: number;
  isComplete: boolean;
  errors: string[];
  /** Distinct merchants the tracker's rows resolve to. */
  merchants: number;
  /** Rows whose merchant has a website domain / a logo. */
  rowsWithBrand: number;
  rowsWithLogo: number;
  /** Merchants the model was asked to identify. */
  aiLookups: number;
}

/** GET /api/tracker-settings/[id]/ai-stats */
export interface AiAccuracyPoint {
  date: string;
  total: number;
  correct: number;
  accuracy: number;
  averageConfidence: number;
}

export interface AiAccuracyStats {
  series: AiAccuracyPoint[];
  summary: {
    /** AI predictions only; rules, history, brands and keywords are excluded. */
    total: number;
    correct: number;
    corrected: number;
    accuracy: number;
    averageConfidence: number;
  };
  /** Every logged decision by source, AI or not. */
  bySource: Partial<Record<DecisionSource, number>>;
}

// ------------------------------------------------- recurring: upcoming, detection

/** A future occurrence of a series, for the Overview "Coming up" card. Never counted in totals. */
export interface UpcomingPayment {
  seriesId: Id;
  date: DateString;
  /** Days from today; 1 is tomorrow. */
  daysUntil: number;
  type: TransactionType;
  description: string;
  /** Expected amount: the series amount. */
  amount: number;
  category: string;
  accountId: Id | null;
  /** The payee as resolved on the series' latest booking, if any. */
  merchant: MerchantSummary | null;
  frequency: Frequency;
  interval: number;
}

/** A recurring payment found in the history that is not a series yet. */
export interface RecurringSuggestion {
  /** Pass back to accept. */
  id: string;
  merchantKey: string;
  type: TransactionType;
  description: string;
  frequency: Frequency;
  interval: number;
  /** "weekly", "biweekly", "monthly", "quarterly", "half-yearly" or "yearly". */
  cadence: string;
  /** The latest amount, which is what the series would expect. */
  amount: number;
  minAmount: number;
  maxAmount: number;
  anchorDay: number | null;
  category: string;
  accountId: Id | null;
  /** 0-100. */
  confidence: number;
  occurrences: number;
  firstDate: DateString;
  lastDate: DateString;
  nextExpectedDate: DateString | null;
  transactionIds: Id[];
}

// ------------------------------------------------------ transaction list

/** Spending and income of one month in a filtered transaction list. Transfers count in neither. */
export interface MonthTotals {
  expenses: number;
  income: number;
}

// ---------------------------------------------------------------- trips: totals

/** GET /api/trips/totals: what each trip's linked bookings add up to. */
export interface TripTotals {
  tripId: Id;
  /** Linked bookings in this tracker. */
  count: number;
  expenses: number;
  income: number;
}

// ------------------------------------------------------------------ budgets

/** `range` runs between two dates; `monthly` and `yearly` restart each calendar month or year. */
export type BudgetPeriod = "range" | "monthly" | "yearly";

export interface Budget {
  id: Id;
  title: string;
  emoji: string | null;
  amount: number;
  period: BudgetPeriod;
  /** Only for `range`. */
  startDate: DateString | null;
  endDate: DateString | null;
  /** Category names whose expenses in the period count on their own. */
  categories: string[];
  /** Added by hand. */
  transactionIds: Id[];
  /** Category matches taken back out by hand. */
  excludedIds: Id[];
  /** Suggest bookings from shops that are already in the budget. */
  askOnMatch: boolean;
  /** Show the remaining amount after every booking that counts. */
  notifyEach: boolean;
  /** Extra warning once this share (percent) is used; 0 is off. */
  warnAt: number;
  /** Shows the planned item list. */
  itemsEnabled: boolean;
  /** Booking id -> the part of it that counts, when not all of it does. */
  amounts: Record<Id, number>;
}

/** "ok" below 80 % (or the budget's own warning), "warn" from there, "over" once exceeded. */
export type BudgetTone = "ok" | "warn" | "over";

/** Where a budget stands in its current period. */
export interface BudgetStatus {
  windowStart: DateString;
  windowEnd: DateString;
  /** Expenses minus refunds of the counted bookings. */
  spent: number;
  /** Negative once exceeded. */
  left: number;
  /** 0-1+, spent / amount. */
  share: number;
  /** 0-1, how far through the period today is. */
  pace: number;
  tone: BudgetTone;
  /** Days left including today; 0 once the period is over. */
  daysLeft: number;
  isActive: boolean;
  count: number;
}

export interface BudgetSummary {
  budget: Budget;
  status: BudgetStatus;
}

export interface BudgetItem {
  id: Id;
  budgetId: Id;
  title: string;
  note: string | null;
  plannedAmount: number;
  done: boolean;
  transactionIds: Id[];
  /** Reveal day of a surprise item; until then only its owner sees title and note. */
  surpriseUntil: DateString | null;
  isHidden: boolean;
  isMine: boolean;
}

/** GET /api/budgets/:id */
export interface BudgetDetail extends BudgetSummary {
  items: BudgetItem[];
  /** The counted bookings of the current period, newest first. */
  transactions: Transaction[];
}

/** A booking that may belong to a budget, or one that was just counted. */
export interface BudgetSuggestion {
  budgetId: Id;
  budgetTitle: string;
  budgetEmoji: string | null;
  transaction: Transaction;
  /** The budget's state if the booking counts (for `counted`, as it stands). */
  status: BudgetStatus;
}

/** GET /api/budgets/check */
export interface BudgetCheck {
  /** Budgets that count the booking, after it. */
  counted: BudgetSuggestion[];
  /** Budgets it might belong to. */
  suggested: BudgetSuggestion[];
}

/** One message of the support chat, GET /api/support/messages. */
export interface SupportMessage {
  id: number;
  text: string;
  isFromTeam: boolean;
  /** Who answered; null for the user's own messages. */
  author: string | null;
  sentAt: string;
}
