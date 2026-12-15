import { describe, expect, test } from "vitest";

import { shiftDays } from "../dates";
import { detectRecurring, type DetectRow } from "./detect";

const TODAY = "2026-12-15";
let seq = 0;

const row = (date: string, amount: number, description: string, over: Partial<DetectRow> = {}) =>
  ({
    id: `row${String(++seq).padStart(12, "0")}`,
    date,
    amount,
    description,
    type: "expense",
    category: "entertainment",
    accountId: "acc000000000001",
    ...over,
  }) satisfies DetectRow;

/** Monthly dates around the 14th with a day or two of bank drift. */
const monthly = (days: number[], from = 2026 * 12 + 5): string[] =>
  days.map((day, i) => {
    const m = from + i;
    return `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  });

describe("detectRecurring", () => {
  test("Netflix on drifting days is a monthly suggestion with the next date", () => {
    const rows = monthly([14, 16, 14, 15, 14, 16]).map((d) =>
      row(d, 12.99, "NETFLIX INTERNATIONAL B.V."),
    );
    const [s] = detectRecurring(rows, { today: TODAY });
    expect(s).toMatchObject({
      merchantKey: "netflix",
      frequency: "monthly",
      interval: 1,
      amount: 12.99,
      anchorDay: 15,
      occurrences: 6,
      nextExpectedDate: "2026-12-15",
    });
    expect(s!.confidence).toBeGreaterThanOrEqual(85);
    expect(s!.transactionIds).toHaveLength(6);
  });

  test("a price increase 12.99 -> 13.99 stays one series and expects the new price", () => {
    const dates = monthly([14, 14, 14, 14, 14, 14]);
    const rows = dates.map((d, i) =>
      row(d, i < 3 ? 12.99 : 13.99, "PayPal Europe S.a.r.l. et Cie S.C.A 1043/NETFLIX"),
    );
    const found = detectRecurring(rows, { today: TODAY });
    expect(found).toHaveLength(1);
    expect(found[0]!.amount).toBe(13.99);
    expect(found[0]!.minAmount).toBe(12.99);
  });

  test("two subscriptions at the same merchant with different amounts stay apart", () => {
    const dates = monthly([3, 3, 3, 3, 3, 3]);
    const rows = [
      ...dates.map((d) => row(d, 2.99, "APPLE.COM/BILL")),
      ...dates.map((d) => row(d, 10.99, "APPLE.COM/BILL")),
    ];
    const found = detectRecurring(rows, { today: TODAY });
    expect(found.map((s) => s.amount).sort()).toEqual([10.99, 2.99]);
  });

  test("a biweekly salary", () => {
    const rows = Array.from({ length: 10 }, (_, i) =>
      row(shiftDays("2026-08-07", i * 14), 1450, "Gehalt Muster GmbH", {
        type: "income",
        category: "salary",
      }),
    );
    const [s] = detectRecurring(rows, { today: TODAY });
    expect(s).toMatchObject({
      type: "income",
      frequency: "weekly",
      interval: 2,
      cadence: "biweekly",
    });
    expect(s!.nextExpectedDate).toBe("2026-12-25");
  });

  test("quarterly insurance", () => {
    const rows = ["2025-12-01", "2026-03-02", "2026-06-01", "2026-09-01", "2026-12-01"].map((d) =>
      row(d, 89.4, "SEPA-Lastschrift Wiener Staedtische Versicherung AG Vertrag 4711"),
    );
    const [s] = detectRecurring(rows, { today: TODAY });
    expect(s).toMatchObject({ frequency: "monthly", interval: 3, cadence: "quarterly" });
    expect(s!.nextExpectedDate).toBe("2027-03-01");
  });

  test("a utility bill with references in the text", () => {
    const rows = monthly([28, 28, 29, 28, 30, 28]).map((d, i) =>
      row(d, 39.99, `SEPA-Lastschrift Vodafone GmbH Kd-Nr 1234 Rg 2026-${i + 1}`),
    );
    expect(detectRecurring(rows, { today: TODAY })[0]?.merchantKey).toBe("vodafone");
  });

  test("supermarket visits are not recurring", () => {
    const amounts = [23.45, 61.2, 12.8, 44.1, 8.99, 35.5, 27.3, 52.75, 18.4, 31.9, 9.6, 47.25];
    const gaps = [2, 5, 3, 7, 1, 4, 6, 2, 3, 8, 2];
    let date = "2026-10-01";
    const rows = amounts.map((amount, i) => {
      if (i) date = shiftDays(date, gaps[i - 1]!);
      return row(date, amount, "Kartenzahlung REWE SAGT DANKE 4711", { category: "food" });
    });
    expect(detectRecurring(rows, { today: TODAY })).toEqual([]);
  });

  test("a weekly shop with varying amounts is not a subscription", () => {
    const rows = Array.from({ length: 12 }, (_, i) =>
      row(shiftDays("2026-09-05", i * 7), 40 + ((i * 17) % 35), "BILLA DANKT 0815"),
    );
    expect(detectRecurring(rows, { today: TODAY })).toEqual([]);
  });

  test("two payments are not enough for a monthly series", () => {
    const rows = monthly([14, 14], 2026 * 12 + 9).map((d) => row(d, 9.99, "Spotify AB"));
    expect(detectRecurring(rows, { today: TODAY })).toEqual([]);
  });

  test("a subscription that stopped months ago is not suggested", () => {
    const rows = monthly([14, 14, 14, 14], 2025 * 12 + 11).map((d) => row(d, 9.99, "Spotify AB"));
    expect(detectRecurring(rows, { today: TODAY })).toEqual([]);
  });

  test("an existing series for the payee hides the suggestion", () => {
    const rows = monthly([14, 15, 14, 14]).map((d) => row(d, 12.99, "NETFLIX.COM"));
    const series = [{ type: "expense" as const, description: "Netflix", amount: 12.99 }];
    expect(detectRecurring(rows, { today: TODAY, series })).toEqual([]);
  });

  test("a dismissed suggestion stays dismissed after a small price change", () => {
    const rows = monthly([14, 15, 14, 14]).map((d) => row(d, 13.99, "NETFLIX.COM"));
    const dismissed = [{ type: "expense" as const, merchantKey: "netflix", amount: 12.99 }];
    expect(detectRecurring(rows, { today: TODAY, dismissed })).toEqual([]);
  });

  test("one missed month still reads as monthly", () => {
    const rows = [
      "2026-06-14",
      "2026-07-14",
      "2026-09-14",
      "2026-10-14",
      "2026-11-14",
      "2026-12-14",
    ].map((d) => row(d, 30, "McFit GmbH"));
    expect(detectRecurring(rows, { today: TODAY })[0]?.cadence).toBe("monthly");
  });
});
