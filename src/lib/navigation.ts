/**
 * Every screen of Carrot Tracker, once, for the web and the native apps. The
 * web sidebar, the settings menu and the app's tabs and More list all read
 * from here, and a test checks that each screen has a page on both sides. A
 * new screen starts here, so it cannot ship on one platform only.
 *
 * Icons stay with each platform (lucide-react vs lucide-react-native); both
 * map every key, so a missing icon is a type error.
 */

import { type Message, msg } from "@/lib/i18n";

export type ScreenKey =
  | "overview"
  | "transactions"
  | "statistics"
  | "recurring"
  | "trips"
  | "budgets"
  | "import"
  | "bank"
  | "general"
  | "members"
  | "accounts"
  | "ai"
  | "mcp"
  | "admin"
  | "account"
  | "support";

export interface ScreenInfo {
  label: Message;
  description: Message;
  /** The page in the web app. */
  web: string;
  /** The route in the native app (expo-router). */
  app: string;
  ownerOnly?: boolean;
  /** Carries the period and account filters along on the web. */
  keepsFilters?: boolean;
}

export const screens: Record<ScreenKey, ScreenInfo> = {
  overview: {
    label: msg("Overview"),
    description: msg("Balance, spending and what is coming up"),
    web: "/dashboard/tracker",
    app: "/",
    keepsFilters: true,
  },
  transactions: {
    label: msg("Transactions"),
    description: msg("Every booking, searchable"),
    web: "/dashboard/transactions",
    app: "/transactions",
    keepsFilters: true,
  },
  statistics: {
    label: msg("Statistics"),
    description: msg("Where the money goes"),
    web: "/dashboard/statistics",
    app: "/statistics",
    keepsFilters: true,
  },
  recurring: {
    label: msg("Recurring"),
    description: msg("Subscriptions and regular payments"),
    web: "/dashboard/recurring",
    app: "/recurring",
  },
  trips: {
    label: msg("Trips"),
    description: msg("What each journey cost"),
    web: "/dashboard/trips",
    app: "/trips",
  },
  budgets: {
    label: msg("Budgets"),
    description: msg("Limits for a goal or a season, with a gift list"),
    web: "/dashboard/budgets",
    app: "/budgets",
  },
  import: {
    label: msg("Import CSV"),
    description: msg("Add bookings from a bank statement"),
    web: "/dashboard/upload-statement",
    app: "/import",
  },
  bank: {
    label: msg("Bank sync"),
    description: msg("Connected banks and accounts"),
    web: "/dashboard/settings/bank-sync",
    app: "/bank",
  },
  general: {
    label: msg("General"),
    description: msg("Name of the tracker, switching and leaving"),
    web: "/dashboard/settings/general",
    app: "/settings/tracker",
  },
  members: {
    label: msg("Members"),
    description: msg("Who has access, invitations"),
    web: "/dashboard/settings/members",
    app: "/settings/tracker",
  },
  accounts: {
    label: msg("Accounts"),
    description: msg("Where bookings are kept"),
    web: "/dashboard/settings/accounts",
    app: "/settings/accounts",
  },
  ai: {
    label: msg("AI categorization"),
    description: msg("Provider, model and learned rules"),
    web: "/dashboard/settings/ai",
    app: "/settings/ai",
    ownerOnly: true,
  },
  mcp: {
    label: msg("Connect Claude (MCP)"),
    description: msg("Tokens for the MCP connector"),
    web: "/dashboard/settings/mcp",
    app: "/settings/claude",
  },
  admin: {
    label: msg("Admin and data"),
    description: msg("Merchant logos, deleting data"),
    web: "/dashboard/settings/admin",
    app: "/settings/admin",
    ownerOnly: true,
  },
  account: {
    label: msg("Your account"),
    description: msg("Deleting your account"),
    web: "/dashboard/settings/account",
    app: "/settings/account",
  },
  support: {
    label: msg("Support"),
    description: msg("Ask a question or report a problem"),
    web: "/dashboard/support",
    app: "/support",
  },
};

/** The sidebar on the web and the tab bar plus "Money" group in the app. */
export const mainScreens: ScreenKey[] = [
  "overview",
  "transactions",
  "recurring",
  "statistics",
  "trips",
  "budgets",
];
export const dataScreens: ScreenKey[] = ["import", "bank"];
export const settingsScreens: ScreenKey[] = [
  "general",
  "members",
  "accounts",
  "bank",
  "ai",
  "mcp",
  "admin",
  "account",
];
/** The app's tab bar; everything else is reached through More. */
export const tabScreens: ScreenKey[] = ["overview", "transactions", "statistics"];
