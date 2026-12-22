import {
  ChartColumn,
  House,
  Landmark,
  List,
  type LucideIcon,
  MessageCircle,
  PiggyBank,
  Plane,
  Repeat,
  Settings,
  Upload,
} from "lucide-react";

import { type Message, msg } from "@/lib/i18n";
import { screens } from "@/lib/navigation";

export type NavKey =
  | "overview"
  | "transactions"
  | "recurring"
  | "statistics"
  | "trips"
  | "budgets"
  | "import"
  | "bank"
  | "support"
  | "settings";

export interface NavItem {
  key: NavKey;
  label: Message;
  href: string;
  icon: LucideIcon;
  /** Carries the period and account filters along. */
  keepsFilters?: boolean;
}

const item = (key: Exclude<NavKey, "settings">, icon: LucideIcon): NavItem => ({
  key,
  label: screens[key].label,
  href: screens[key].web,
  icon,
  keepsFilters: screens[key].keepsFilters,
});

export const navItems: Record<NavKey, NavItem> = {
  overview: item("overview", House),
  transactions: item("transactions", List),
  recurring: item("recurring", Repeat),
  statistics: item("statistics", ChartColumn),
  trips: item("trips", Plane),
  budgets: item("budgets", PiggyBank),
  import: item("import", Upload),
  bank: item("bank", Landmark),
  support: item("support", MessageCircle),
  settings: { key: "settings", label: msg("Settings"), href: screens.general.web, icon: Settings },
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
export const moreNav: NavKey[] = [
  "recurring",
  "trips",
  "budgets",
  "import",
  "bank",
  "support",
  "settings",
];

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
  for (const key of ["recurring", "statistics", "trips", "budgets", "support"] as const) {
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
