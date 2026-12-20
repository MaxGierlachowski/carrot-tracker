/**
 * Every screen of Carrot Tracker, once, for the web and the native apps. The
 * web sidebar, the settings menu and the app's tabs and More list all read
 * from here, and a test checks that each screen has a page on both sides. A
 * new screen starts here, so it cannot ship on one platform only.
 *
 * Icons stay with each platform (lucide-react vs lucide-react-native); both
 * map every key, so a missing icon is a type error.
 */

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
  | "admin";

export interface ScreenInfo {
  label: string;
  description: string;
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
    label: "Overview",
    description: "Balance, spending and what is coming up",
    web: "/dashboard/tracker",
    app: "/",
    keepsFilters: true,
  },
  transactions: {
    label: "Transactions",
    description: "Every booking, searchable",
    web: "/dashboard/transactions",
    app: "/transactions",
    keepsFilters: true,
  },
  statistics: {
    label: "Statistics",
    description: "Where the money goes",
    web: "/dashboard/statistics",
    app: "/statistics",
    keepsFilters: true,
  },
  recurring: {
    label: "Recurring",
    description: "Subscriptions and regular payments",
    web: "/dashboard/recurring",
    app: "/recurring",
  },
  trips: {
    label: "Trips",
    description: "What each journey cost",
    web: "/dashboard/trips",
    app: "/trips",
  },
  budgets: {
    label: "Budgets",
    description: "Limits for a goal or a season, with a gift list",
    web: "/dashboard/budgets",
    app: "/budgets",
  },
  import: {
    label: "Import CSV",
    description: "Add bookings from a bank statement",
    web: "/dashboard/upload-statement",
    app: "/import",
  },
  bank: {
    label: "Bank sync",
    description: "Connected banks and accounts",
    web: "/dashboard/settings/bank-sync",
    app: "/bank",
  },
  general: {
    label: "General",
    description: "Name of the tracker, switching and leaving",
    web: "/dashboard/settings/general",
    app: "/settings/tracker",
  },
  members: {
    label: "Members",
    description: "Who has access, invitations",
    web: "/dashboard/settings/members",
    app: "/settings/tracker",
  },
  accounts: {
    label: "Accounts",
    description: "Where bookings are kept",
    web: "/dashboard/settings/accounts",
    app: "/settings/accounts",
  },
  ai: {
    label: "AI categorization",
    description: "Provider, model and learned rules",
    web: "/dashboard/settings/ai",
    app: "/settings/ai",
    ownerOnly: true,
  },
  mcp: {
    label: "Connect Claude (MCP)",
    description: "Tokens for the MCP connector",
    web: "/dashboard/settings/mcp",
    app: "/settings/claude",
  },
  admin: {
    label: "Admin and data",
    description: "Merchant logos, deleting data",
    web: "/dashboard/settings/admin",
    app: "/settings/admin",
    ownerOnly: true,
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
];
/** The app's tab bar; everything else is reached through More. */
export const tabScreens: ScreenKey[] = ["overview", "transactions", "statistics"];
