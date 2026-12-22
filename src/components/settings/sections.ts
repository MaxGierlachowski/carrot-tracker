import { screens } from "@/lib/navigation";

/** The settings routes, /dashboard/settings/<slug>, in SettingsNav order. */
export const settingsSections = (
  [
    ["general", "general"],
    ["members", "members"],
    ["accounts", "accounts"],
    ["bank-sync", "bank"],
    ["ai", "ai"],
    ["mcp", "mcp"],
    ["admin", "admin"],
    ["account", "account"],
  ] as const
).map(([slug, key]) => ({
  slug,
  label: screens[key].label,
  icon: key,
  ownerOnly: Boolean(screens[key].ownerOnly),
}));

export type SettingsSlug = (typeof settingsSections)[number]["slug"];

export function isSettingsSlug(value: string | undefined): value is SettingsSlug {
  return settingsSections.some((s) => s.slug === value);
}

/** The old `?tab=` values of the single settings page, for links and the bank callback. */
export const legacyTabs: Record<string, SettingsSlug> = {
  general: "general",
  members: "members",
  integrations: "bank-sync",
  ai: "ai",
  admin: "admin",
};
