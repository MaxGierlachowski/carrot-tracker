/**
 * Request validation. Every API route parses its body and query string through
 * one of these before touching a repository, so a route body is never used
 * unvalidated and the error message is consistent.
 *
 * Shared with the client so a form can validate against the same rules the
 * server enforces.
 */
import { z } from "zod";

export const recordId = z.string().regex(/^[a-z0-9]{15}$/, "Invalid id");

export const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), "Not a real date");

export const transactionType = z.enum(["expense", "income"]);
export const categorySource = z.enum(["ai", "keyword", "merchant", "manual"]);
export const frequency = z.enum(["daily", "weekly", "monthly", "yearly"]);

/** Money is stored as a decimal with 2 places; reject more precision rather
 *  than silently rounding a user's input. */
export const amount = z
  .number()
  .positive("Amount must be greater than zero")
  .max(99_999_999.99, "Amount is too large")
  .refine(
    (n) => Number.isInteger(Math.round(n * 100)) && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6,
    {
      message: "Amount can have at most 2 decimal places",
    },
  );

const description = z.string().trim().min(1, "Description is required").max(500);
const categoryName = z.string().trim().min(1, "Category is required").max(100);

// ------------------------------------------------------------- transactions

export const createTransactionBody = z.object({
  type: transactionType,
  description,
  amount,
  category: categoryName,
  date: dateString,
  accountId: recordId.nullish(),
  categorySource: categorySource.default("manual"),
  surpriseUntil: dateString.nullish(),
});
export type CreateTransactionBody = z.infer<typeof createTransactionBody>;

export const updateTransactionBody = createTransactionBody.partial().extend({
  reconciled: z.boolean().optional(),
  merchantId: recordId.nullish(),
});
export type UpdateTransactionBody = z.infer<typeof updateTransactionBody>;

/** How an edit or delete applies to a recurring series. */
export type SeriesMode = "single" | "future" | "all";

export const seriesMode = z
  .enum(["single", "future", "all"])
  .optional()
  .transform((v): SeriesMode => v ?? "single");

/**
 * A query-string integer that falls back rather than rejecting: a malformed
 * `page` should show page one, not fail the request. Clamped into range.
 */
const numeric = (fallback: number, min: number, max: number) =>
  z
    .union([z.string(), z.number()])
    .optional()
    .transform((raw) => {
      const n = typeof raw === "string" ? Number(raw) : raw;
      if (n === undefined || !Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, Math.trunc(n)));
    });

export const transactionSortFields = [
  "date",
  "amount",
  "description",
  "category",
  "created",
  "confidence",
] as const;
export type TransactionSortField = (typeof transactionSortFields)[number];

/**
 * The sort field, falling back rather than rejecting.
 *
 * A client that sends a sort value this build does not know -- a cached bundle
 * after a rename, say -- should degrade to the default order. Rejecting it
 * blanks the whole list with a validation error instead.
 */
const sortBy = z
  .unknown()
  .optional()
  .transform((raw): TransactionSortField =>
    transactionSortFields.includes(raw as TransactionSortField)
      ? (raw as TransactionSortField)
      : "date",
  );

/**
 * One category, or a comma-joined list of them: the category filter is
 * multi-select in the UI and has to reach the server whole, or the rows of
 * every category but the first are silently dropped.
 */
const categoryList = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((raw): string[] => {
    const parts = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",") : [];
    return parts
      .flatMap((part) => part.split(","))
      .map((part) => part.trim())
      .filter(Boolean)
      .slice(0, 50);
  });

/** `z.coerce.boolean()` would read the string "false" as true. */
const queryFlag = z
  .union([z.string(), z.boolean()])
  .optional()
  .transform((raw): boolean => raw === true || raw === "true");

export const transactionQuery = z.object({
  page: numeric(1, 1, 100_000),
  perPage: numeric(50, 1, 100),
  startDate: dateString.optional(),
  endDate: dateString.optional(),
  /** `transfer` keeps only the rows standing in for matched transfer pairs. */
  type: z.enum(["expense", "income", "transfer"]).optional(),
  category: categoryList,
  search: z.string().max(200).optional(),
  /** Only rows whose category has this status, e.g. `review`. */
  categoryStatus: z.enum(["confirmed", "suggested", "review"]).optional(),
  accountId: recordId.optional(),
  aiCategorized: queryFlag,
  sortBy,
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});
export type TransactionQuery = z.infer<typeof transactionQuery>;

// --------------------------------------------------------------- recurring

export const weekendRoll = z.enum(["none", "following", "preceding"]);

/** Schedule detail beyond frequency; every field optional, defaults keep the old behaviour. */
export const recurringScheduleFields = {
  interval: z.number().int().min(1).max(52).optional(),
  anchorDay: z.number().int().min(1).max(31).nullish(),
  weekendRoll: weekendRoll.optional(),
  toleranceDays: z.number().int().min(0).max(15).nullish(),
  amountTolerance: z.number().min(0).max(99_999_999.99).nullish(),
};

export const createRecurringBody = z.object({
  type: transactionType,
  description,
  amount,
  category: categoryName,
  frequency,
  startDate: dateString,
  endDate: dateString.nullish(),
  accountId: recordId.nullish(),
  ...recurringScheduleFields,
});
export type CreateRecurringBody = z.infer<typeof createRecurringBody>;

export const updateRecurringBody = createRecurringBody.partial().omit({ type: true });
export type UpdateRecurringBody = z.infer<typeof updateRecurringBody>;

/** Merges the series in the path into `targetId`, which survives. */
export const mergeRecurringBody = z.object({ targetId: recordId });
export type MergeRecurringBody = z.infer<typeof mergeRecurringBody>;

/** Adds an existing transaction to the series in the path. */
export const assignRecurringBody = z.object({ transactionId: recordId });
export type AssignRecurringBody = z.infer<typeof assignRecurringBody>;

// ------------------------------------------- recurring: upcoming and detection

export const upcomingQuery = z.object({
  days: numeric(30, 1, 366),
});

export const acceptSuggestionBody = z.object({
  /** `RecurringSuggestion.id` from GET /api/recurring/suggestions. */
  id: recordId,
  description: description.optional(),
  category: categoryName.optional(),
  amount: amount.optional(),
});
export type AcceptSuggestionBody = z.infer<typeof acceptSuggestionBody>;

export const dismissSuggestionBody = z.object({
  merchantKey: z.string().trim().min(1).max(200),
  type: transactionType,
  amount: z.number().min(0).max(99_999_999.99),
});
export type DismissSuggestionBody = z.infer<typeof dismissSuggestionBody>;

// ------------------------------------------------------ trackers, accounts

export const createTrackerBody = z.object({
  name: z.string().trim().min(1).max(100),
});

export const createAccountBody = z.object({
  name: z.string().trim().min(1).max(255),
  /** Nullable as well as optional: clearing the IBAN is a real edit. */
  iban: z.string().trim().max(34).nullish(),
});

export const updateAccountBody = createAccountBody.partial();

export const createCategoryBody = z.object({
  name: categoryName,
  type: transactionType,
  emoji: z.string().max(16).optional(),
});

// -------------------------------------------------------------- invitations

/** Normalised before validation, so pasted addresses with stray spaces pass. */
const emailAddress = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address"));

export const createInvitationBody = z.object({
  email: emailAddress,
});

// --------------------------------------------------------------------- auth

const password = z.string().min(8, "Password must be at least 8 characters").max(128);

/**
 * Post-login redirect. Only same-site absolute paths are accepted: an open
 * redirect here would let a phishing link bounce a freshly authenticated user
 * to an attacker's page.
 */
export const returnTo = z
  .string()
  .max(500)
  .refine((v) => v.startsWith("/") && !v.startsWith("//") && !v.includes("://"), {
    message: "Invalid redirect",
  });

export const loginBody = z.object({
  email: emailAddress,
  password: z.string().min(1, "Password is required"),
  returnTo: returnTo.optional(),
});
export type LoginBody = z.infer<typeof loginBody>;

export const signupBody = z
  .object({
    email: emailAddress,
    password,
    passwordConfirm: z.string(),
  })
  .refine((v) => v.password === v.passwordConfirm, {
    message: "Passwords do not match",
    path: ["passwordConfirm"],
  });
export type SignupBody = z.infer<typeof signupBody>;

/** The password again, to confirm deleting the account. */
export const deleteAccountBody = z.object({
  password: z.string().min(1, "Password is required"),
});

// ----------------------------------------------------------------- settings

export const aiProviderChoice = z.enum(["auto", "litellm", "jev"]);
export const aiProviderName = z.enum(["litellm", "jev"]);

const apiKey = z.string().trim().max(255);
const aiBaseUrl = z
  .url({ protocol: /^https?$/, message: "Use an http or https URL" })
  .max(500)
  .nullish();

export const updateTrackerSettingsBody = z.object({
  aiEnabled: z.boolean().optional(),
  aiProvider: aiProviderChoice.optional(),
  aiModel: z.string().max(100).nullish(),
  aiCustomPrompt: z.string().max(5000).nullish(),
  aiBaseUrl,
  /** Empty or omitted keeps the stored key; `removeApiKey` clears it. */
  aiApiKey: apiKey.optional(),
  removeApiKey: z.boolean().optional(),
  jevModel: z.string().max(100).nullish(),
  jevApiKey: apiKey.optional(),
  removeJevKey: z.boolean().optional(),
});

export const modelsQuery = z.object({ provider: aiProviderName.default("litellm") });

/** Unsaved values from the form win over the stored ones; an empty key keeps the stored key. */
export const testConnectionBody = z.object({
  provider: aiProviderName,
  baseUrl: aiBaseUrl,
  apiKey: apiKey.optional(),
  model: z.string().max(100).nullish(),
});

// --------------------------------------------------------------- api tokens

export const createApiTokenBody = z.object({
  name: z.string().trim().min(1, "Give the token a name").max(100),
});

// --------------------------------------------------------------- bank sync

export const countryCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, "Use a two-letter country code");

export const connectBankBody = z.object({
  bankName: z.string().trim().min(1).max(200),
  country: countryCode,
  /** The native app gets the bank's answer through a deep link instead of the web page. */
  client: z.enum(["web", "app"]).default("web"),
});

/** What the bank sent back, as the app received it. */
export const completeBankBody = z.object({
  state: z.string().max(64),
  code: z.string().max(2000).nullish(),
  error: z.string().max(500).nullish(),
});

export const updateBankAccountBody = z
  .object({
    /** Import into this existing account. */
    accountId: recordId.nullish(),
    /** Or create a new account with this name and import into it. */
    createAccountName: z.string().trim().min(1).max(255).optional(),
    syncEnabled: z.boolean().optional(),
    syncFrom: dateString.nullish(),
    /** The user's own name for this bank account; empty or null clears it. */
    customName: z.string().trim().max(100).nullish(),
  })
  .refine((v) => !(v.accountId && v.createAccountName), {
    message: "Pick an existing account or a new name, not both",
  });

// -------------------------------------------------------------------- trips

export const createTripBody = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).nullish(),
  coverPhotoUrl: z.url().nullish(),
  startDate: dateString.nullish(),
  endDate: dateString.nullish(),
});

export const updateTripBody = createTripBody.partial();

export const tripTransactionsBody = z.object({
  transactionIds: z.array(recordId).min(1).max(500),
});

// =================================================== backend-core additions
// Query strings, statement import and bulk actions. Kept in one block so
// parallel edits to this file stay easy to merge.

/**
 * An optional account filter from a query string. The UI sends the literal
 * "null" (and sometimes "") for "all accounts", so both mean "no filter".
 */
const accountFilter = z
  .union([recordId, z.literal("null"), z.literal("")])
  .optional()
  .transform((v): string | undefined => (v && v !== "null" ? v : undefined));

/** An optional date from a query string; an empty value means "not given". */
const optionalQueryDate = z
  .union([dateString, z.literal("")])
  .optional()
  .transform((v): string | undefined => v || undefined);

/** `GET /api/summary`. `compare=previous` adds the period just before. */
export const summaryQuery = z.object({
  startDate: optionalQueryDate,
  endDate: optionalQueryDate,
  accountId: accountFilter,
  compare: z.enum(["previous"]).optional(),
});

/** `GET /api/statistics/by-category`. */
export const periodQuery = z.object({
  startDate: optionalQueryDate,
  endDate: optionalQueryDate,
  accountId: accountFilter,
});

/** `GET /api/statistics`. */
export const statisticsQuery = periodQuery.extend({
  granularity: z.enum(["days", "months"], "granularity must be 'days' or 'months'"),
});

/** `GET /api/statistics/category`. */
export const categoryDetailQuery = periodQuery.extend({
  category: z.string().trim().min(1, "category is required").max(100),
});

/** `GET /api/categories`. An unknown type means "both", as it always did. */
export const categoriesQuery = z.object({
  type: z
    .string()
    .optional()
    .transform((v) => (v === "expense" || v === "income" ? v : undefined)),
});

/** `GET /api/tracker-settings/[id]/ai-stats`. */
export const aiStatsQuery = z.object({
  days: numeric(30, 1, 365),
});

/** `DELETE /api/trackers/[id]/members?userId=`. */
export const removeMemberQuery = z.object({ userId: recordId });

/** `GET /api/trackers/[id]/members`. */
export const membersQuery = z.object({
  includeInvitations: z
    .string()
    .optional()
    .transform((v) => v !== "false"),
});

/** The column mapping the import review screen sends back, as JSON. */
export const columnMappingSchema = z.object({
  dateColumn: z.string().min(1).max(200),
  descriptionColumn: z.string().min(1).max(200),
  amountColumn: z.string().max(200).optional(),
  debitColumn: z.string().max(200).optional(),
  creditColumn: z.string().max(200).optional(),
  currencyColumn: z.string().max(200).optional(),
  counterpartyColumn: z.string().max(200).optional(),
  indicatorColumn: z.string().max(200).optional(),
});

/** The non-file fields of `POST /api/statements/upload`. */
export const statementUploadFields = z.object({
  dateFormat: z
    .enum(["YYYY-MM-DD", "MM/DD/YYYY", "DD/MM/YYYY", "DD.MM.YYYY"])
    .optional()
    .catch(undefined),
  accountId: recordId.optional().catch(undefined),
  columnMapping: z
    .string()
    .max(5000)
    .optional()
    .transform((raw, ctx) => {
      if (!raw) return undefined;
      try {
        return JSON.parse(raw) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "columnMapping is not valid JSON" });
        return z.NEVER;
      }
    })
    .pipe(columnMappingSchema.optional()),
});

/** `POST /api/statements/add-new`. `categorySource` is accepted but ignored. */
export const addStatementRowsBody = z.object({
  accountId: recordId.nullish(),
  transactions: z
    .array(
      z.object({
        type: transactionType,
        description,
        amount,
        date: dateString,
        category: categoryName,
        categorySource: categorySource.optional(),
        /** The row's free text when its description is the counterparty. */
        remittance: z.string().trim().max(500).optional(),
      }),
    )
    .min(1)
    .max(500),
});

/** `POST /api/transactions/bulk`. */
export const bulkTransactionsBody = z.discriminatedUnion("action", [
  z.object({ action: z.literal("delete"), ids: z.array(recordId).min(1).max(500) }),
  z.object({
    action: z.literal("setCategory"),
    ids: z.array(recordId).min(1).max(500),
    value: categoryName,
  }),
  z.object({
    action: z.literal("setAccount"),
    ids: z.array(recordId).min(1).max(500),
    /** `null` clears the account. */
    value: recordId.nullable(),
  }),
  z.object({
    action: z.literal("assignTrip"),
    ids: z.array(recordId).min(1).max(500),
    value: recordId,
  }),
]);
export type BulkTransactionsBody = z.infer<typeof bulkTransactionsBody>;

/** `POST /api/invitations/confirm`, from the confirmation page's form. */
export const confirmInvitationBody = z.object({
  token: z.string().trim().min(1).max(200),
});

// ------------------------------------------------------ AI categorization

export const categorizeBody = z.object({
  transactionIds: z.array(recordId).min(1).max(500),
});

/** `fresh` also re-decides the user's own choices, ignoring what was learned. */
export const categorizeAllBody = z.object({
  fresh: z.boolean().default(false),
});

/** Confirm the current category of these rows (accepting a suggestion). */
export const acceptCategoriesBody = z.object({
  transactionIds: z.array(recordId).min(1).max(500),
});

export const applySimilarBody = z.object({
  /** The row the user just corrected; its merchant and category are used. */
  transactionId: recordId,
  /** Only count and list the rows that would change. */
  dryRun: z.boolean().default(false),
});

export const aiFeedbackBody = z.object({
  transactionId: recordId,
  correctedCategory: z.string().trim().min(1).max(100),
});

export const merchantBackfillBody = z
  .object({
    /** Ask the model to identify merchants the brand table does not know. */
    useAi: z.boolean().default(true),
  })
  .default({ useAi: true });

// ------------------------------------------------------------------ budgets

const budgetFields = z.object({
  title: z.string().trim().min(1).max(200),
  emoji: z.string().trim().max(16).nullish(),
  amount: z.number().positive().max(10_000_000),
  period: z.enum(["range", "monthly", "yearly"]),
  startDate: dateString.nullish(),
  endDate: dateString.nullish(),
  categories: z.array(z.string().trim().min(1).max(100)).max(50),
  askOnMatch: z.boolean(),
  notifyEach: z.boolean(),
  warnAt: z.number().int().min(0).max(100),
  itemsEnabled: z.boolean(),
});

const rangeHasDates = (v: {
  period?: string;
  startDate?: string | null;
  endDate?: string | null;
}) => v.period !== "range" || Boolean(v.startDate && v.endDate && v.startDate <= v.endDate);

export const createBudgetBody = budgetFields
  .extend({
    categories: budgetFields.shape.categories.default([]),
    askOnMatch: budgetFields.shape.askOnMatch.default(true),
    notifyEach: budgetFields.shape.notifyEach.default(true),
    warnAt: budgetFields.shape.warnAt.default(80),
    itemsEnabled: budgetFields.shape.itemsEnabled.default(false),
  })
  .refine(rangeHasDates, {
    message: "A date range needs a start and an end, in that order",
  });

// No defaults here: a field left out of an edit stays as it is.
export const updateBudgetBody = budgetFields.partial().refine(rangeHasDates, {
  message: "A date range needs a start and an end, in that order",
});

export const budgetTransactionsBody = z.object({
  transactionIds: z.array(recordId).min(1).max(500),
});

/** Counts only part of a booking; null counts all of it again. */
export const budgetAmountBody = z.object({
  amount: z.number().positive().max(10_000_000).nullable(),
});

export const createBudgetItemBody = z.object({
  title: z.string().trim().min(1).max(200),
  note: z.string().trim().max(500).nullish(),
  plannedAmount: z.number().min(0).max(10_000_000).default(0),
  surpriseUntil: dateString.nullish(),
});

// Spelled out rather than `.partial()`: a partial field keeps its default, so an
// edit that leaves the planned amount out would reset it to 0.
export const updateBudgetItemBody = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  note: z.string().trim().max(500).nullish(),
  plannedAmount: z.number().min(0).max(10_000_000).optional(),
  done: z.boolean().optional(),
  surpriseUntil: dateString.nullish(),
  /** Replaces the bookings that paid for this item. */
  transactionIds: z.array(recordId).max(100).optional(),
});

export const budgetCheckQuery = z.object({ transactionId: recordId });

export const supportMessageBody = z.object({ text: z.string().trim().min(1).max(4000) });

/** The part of Chatwoot's `message_created` webhook that the reply email needs. */
export const supportWebhookBody = z.object({
  event: z.string(),
  message_type: z.string().optional(),
  private: z.boolean().optional(),
  conversation: z
    .object({
      custom_attributes: z.object({ language: z.string().optional() }).nullish(),
      meta: z.object({ sender: z.object({ email: z.string().nullish() }) }),
    })
    .optional(),
});
