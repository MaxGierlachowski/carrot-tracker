import { describe, expect, it } from "vitest";

import { draftFromSeries, draftToBody, emptyDraft, validateDraft } from "@/lib/recurring/draft";
import type { RecurringTemplate } from "@/shared/types";

const series: RecurringTemplate = {
  id: "abcdefghijklmno",
  type: "expense",
  description: "Netflix",
  amount: 15.99,
  category: "entertainment",
  frequency: "monthly",
  startDate: "2026-01-13",
  endDate: null,
  excludedDates: [],
  accountId: null,
  interval: 1,
  anchorDay: 13,
  weekendRoll: "none",
  toleranceDays: null,
  amountTolerance: 2,
  generateFrom: null,
  aliases: [],
};

const valid = { ...emptyDraft("expense", new Date(2026, 11, 15)), description: "Rent" };

describe("series draft", () => {
  it("starts today, monthly, with automatic matching", () => {
    expect(valid).toMatchObject({
      startDate: "2026-12-15",
      frequency: "monthly",
      interval: 1,
      toleranceDays: "",
    });
  });

  it("names the first problem", () => {
    expect(validateDraft({ ...valid, description: " " })).toMatch(/name/);
    expect(validateDraft({ ...valid, amount: "0" })).toMatch(/amount/);
    expect(validateDraft({ ...valid, amount: "960" })).toMatch(/category/);
    const ok = { ...valid, amount: "960", category: "bills" };
    expect(validateDraft(ok)).toBeNull();
    expect(validateDraft({ ...ok, endDate: "2026-01-01" })).toMatch(/end date/);
    expect(validateDraft({ ...ok, anchorDay: "32" })).toMatch(/day/);
    expect(validateDraft({ ...ok, toleranceDays: "2.5" })).toMatch(/early or late/);
    expect(validateDraft({ ...ok, amountTolerance: "-1" })).toMatch(/difference/);
  });

  it("turns empty optional fields into null and keeps the rest", () => {
    const body = draftToBody({ ...valid, amount: "960,50", category: "bills", anchorDay: "1" });
    expect(body).toMatchObject({
      amount: 960.5,
      anchorDay: 1,
      endDate: null,
      accountId: null,
      toleranceDays: null,
      amountTolerance: null,
    });
  });

  it("drops the day of month for weekly series", () => {
    const body = draftToBody({ ...valid, frequency: "weekly", anchorDay: "5" });
    expect(body.anchorDay).toBeNull();
  });

  it("round-trips a stored series", () => {
    const body = draftToBody(draftFromSeries(series));
    expect(body).toMatchObject({ description: "Netflix", amount: 15.99, anchorDay: 13 });
    expect(body.amountTolerance).toBe(2);
  });
});
