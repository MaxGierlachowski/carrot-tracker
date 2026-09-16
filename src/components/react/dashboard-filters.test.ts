import { describe, expect, it } from "vitest";

import { resolveAccountSelection } from "@/components/react/AccountSwitcher";
import { withoutTrackerFilters } from "@/components/react/TrackerSwitcher";
import type { Account } from "@/shared/types";

const accounts: Account[] = [
  { id: "aaaaaaaaaaaaaaa", name: "Karottenbank", iban: null },
  { id: "bbbbbbbbbbbbbbb", name: "Main Account", iban: null },
];

describe("resolveAccountSelection", () => {
  it("keeps the account named in the URL", () => {
    const active = resolveAccountSelection(accounts, {
      accountId: "bbbbbbbbbbbbbbb",
      isExplicitAll: false,
    });
    expect(active?.id).toBe("bbbbbbbbbbbbbbb");
  });

  it("falls back to the first account on a first visit", () => {
    const active = resolveAccountSelection(accounts, { accountId: null, isExplicitAll: false });
    expect(active?.id).toBe("aaaaaaaaaaaaaaa");
  });

  it("keeps an explicit All Accounts instead of force-selecting the first", () => {
    const active = resolveAccountSelection(accounts, { accountId: null, isExplicitAll: true });
    expect(active).toBeNull();
  });

  it("falls back when the remembered account no longer exists", () => {
    const active = resolveAccountSelection(accounts, {
      accountId: "ccccccccccccccc",
      isExplicitAll: false,
    });
    expect(active?.id).toBe("aaaaaaaaaaaaaaa");
  });

  it("returns nothing when the tracker has no accounts", () => {
    expect(resolveAccountSelection([], { accountId: null, isExplicitAll: false })).toBeNull();
  });
});

describe("withoutTrackerFilters", () => {
  it("drops the account and date filters of the tracker being left", () => {
    const next = withoutTrackerFilters(
      "https://example.test/dashboard/tracker?account_id=aaaaaaaaaaaaaaa&account_scope=all&start_date=2026-01-01&end_date=2026-01-31&tab=members",
    );
    expect(next).toBe("https://example.test/dashboard/tracker?tab=members");
  });

  it("leaves a URL that carries no filters alone", () => {
    expect(withoutTrackerFilters("https://example.test/dashboard/statistics")).toBe(
      "https://example.test/dashboard/statistics",
    );
  });
});
