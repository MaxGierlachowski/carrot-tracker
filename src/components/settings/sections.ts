/** The settings routes, /dashboard/settings/<slug>, in SettingsNav order. */
export const settingsSections = [
  { slug: "general", label: "General", icon: "general", ownerOnly: false },
  { slug: "members", label: "Members", icon: "members", ownerOnly: false },
  { slug: "accounts", label: "Accounts", icon: "accounts", ownerOnly: false },
  { slug: "bank-sync", label: "Bank sync", icon: "bank", ownerOnly: false },
  { slug: "ai", label: "AI categorization", icon: "ai", ownerOnly: true },
  { slug: "mcp", label: "Connect Claude (MCP)", icon: "mcp", ownerOnly: false },
  { slug: "admin", label: "Admin and data", icon: "admin", ownerOnly: true },
] as const;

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
