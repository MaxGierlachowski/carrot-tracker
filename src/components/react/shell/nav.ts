import {
  ChartColumn,
  House,
  Landmark,
  List,
  type LucideIcon,
  PiggyBank,
  Plane,
  Repeat,
  Settings,
  Upload,
} from "lucide-react";

export type NavKey =
  | "overview"
  | "transactions"
  | "recurring"
  | "statistics"
  | "trips"
  | "budgets"
  | "import"
  | "bank"
  | "settings";

export interface NavItem {
  key: NavKey;
  label: string;
  href: string;
  icon: LucideIcon;
  /** Carries the period and account filters along. */
  keepsFilters?: boolean;
}

export const navItems: Record<NavKey, NavItem> = {
  overview: {
    key: "overview",
    label: "Overview",
    href: "/dashboard/tracker",
    icon: House,
    keepsFilters: true,
  },
  transactions: {
    key: "transactions",
    label: "Transactions",
    href: "/dashboard/transactions",
    icon: List,
    keepsFilters: true,
  },
  recurring: { key: "recurring", label: "Recurring", href: "/dashboard/recurring", icon: Repeat },
  statistics: {
    key: "statistics",
    label: "Statistics",
    href: "/dashboard/statistics",
    icon: ChartColumn,
    keepsFilters: true,
  },
  trips: { key: "trips", label: "Trips", href: "/dashboard/trips", icon: Plane },
  budgets: { key: "budgets", label: "Budgets", href: "/dashboard/budgets", icon: PiggyBank },
  import: { key: "import", label: "Import CSV", href: "/dashboard/upload-statement", icon: Upload },
  bank: { key: "bank", label: "Bank sync", href: "/dashboard/settings/bank-sync", icon: Landmark },
  settings: {
    key: "settings",
    label: "Settings",
    href: "/dashboard/settings/general",
    icon: Settings,
  },
};

export const mainNav: NavKey[] = [
  "overview",
  "transactions",
  "recurring",
  "statistics",
  "trips",
  "budgets",
];
export const dataNav: NavKey[] = ["import", "bank"];
/** What the mobile "More" sheet holds: everything not in the tab bar. */
export const moreNav: NavKey[] = ["recurring", "trips", "budgets", "import", "bank", "settings"];

/** Which nav item a path belongs to. Bank sync lives under settings but has its own item. */
export function navKeyForPath(pathname: string): NavKey | null {
  const path = pathname.replace(/\/$/, "");
  if (path === "/dashboard" || path.startsWith("/dashboard/tracker")) return "overview";
  if (path.startsWith("/dashboard/settings/bank-sync")) return "bank";
  if (path.startsWith("/dashboard/settings")) return "settings";
  if (path.startsWith("/dashboard/upload-statement")) return "import";
  if (path.startsWith("/dashboard/add-") || path.startsWith("/dashboard/transactions")) {
    return "transactions";
  }
  for (const key of ["recurring", "statistics", "trips", "budgets"] as const) {
    if (path.startsWith(`/dashboard/${key}`)) return key;
  }
  return null;
}

const filterParams = ["start_date", "end_date", "account_id"];

/** Just the filter part of a query string, e.g. `?start_date=…&end_date=…`. */
export function filterQuery(search: string): string {
  const source = new URLSearchParams(search);
  const kept = new URLSearchParams();
  for (const key of filterParams) {
    const value = source.get(key);
    if (value) kept.set(key, value);
  }
  const qs = kept.toString();
  return qs ? `?${qs}` : "";
}

export function hrefFor(item: NavItem, query: string): string {
  return item.keepsFilters ? `${item.href}${query}` : item.href;
}
