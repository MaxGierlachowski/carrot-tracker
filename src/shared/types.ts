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
  /** Set when this row was materialized from a recurring template. */
  recurringId: Id | null;
  merchant: MerchantSummary | null;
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
}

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
}

export interface TrackerMember {
  userId: Id;
  email: string;
  name: string | null;
  role: TrackerRole;
  joined: string;
}

/** Tracker settings as sent to the client. The AI key is never included; only
 *  whether one is stored. */
export interface TrackerSettings {
  aiEnabled: boolean;
  aiModel: string | null;
  aiCustomPrompt: string | null;
  aiBaseUrl: string | null;
  hasApiKey: boolean;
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
