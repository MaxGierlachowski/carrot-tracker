import { describe, expect, test } from "vitest";

import {
  assign,
  type Booking,
  type Expectation,
  MATCH_THRESHOLD,
  matchScore,
  seriesAmountBand,
} from "./match";

const booking = (over: Partial<Booking> = {}): Booking => ({
  date: "2026-11-16",
  amount: 12.99,
  type: "expense",
  description: "NETFLIX INTERNATIONAL B.V.",
  ...over,
});

const series = (over: Partial<Expectation> = {}): Expectation => ({
  date: "2026-11-14",
  amount: 12.99,
  type: "expense",
  descriptions: ["Netflix"],
  toleranceDays: 5,
  amountBand: seriesAmountBand(12.99),
  ...over,
});

describe("matchScore", () => {
  test("Netflix two days late is the same payment (the old matcher scored 69)", () => {
    expect(matchScore(booking(), series())).toBeGreaterThanOrEqual(85);
  });

  test("a PayPal-wrapped booking is recognised", () => {
    const b = booking({ description: "PayPal Europe S.a.r.l. et Cie S.C.A 1043920203/NETFLIX" });
    expect(matchScore(b, series())).toBeGreaterThanOrEqual(85);
  });

  test("a price increase 12.99 -> 13.99 stays inside the series band", () => {
    expect(matchScore(booking({ amount: 13.99 }), series())).toBeGreaterThanOrEqual(
      MATCH_THRESHOLD,
    );
  });

  test("outside the date window is no match", () => {
    expect(matchScore(booking({ date: "2026-11-21" }), series())).toBeNull();
  });

  test("outside the amount band is no match", () => {
    expect(matchScore(booking({ amount: 17.99 }), series())).toBeNull();
  });

  test("the other direction is no match", () => {
    expect(matchScore(booking({ type: "income" }), series())).toBeNull();
  });

  test("rent paid on the 30th, 31st or 2nd for the 1st matches via an earlier booking's text", () => {
    const rent = series({
      date: "2026-12-01",
      amount: 850,
      amountBand: seriesAmountBand(850),
      descriptions: ["Miete Wohnung Dauerauftrag", "Hausverwaltung Gruber Miete 11/2026"],
    });
    for (const date of ["2026-11-29", "2026-11-30", "2026-12-02"]) {
      const b = booking({ date, amount: 850, description: "Hausverwaltung Gruber Miete 12/2026" });
      expect(matchScore(b, rent)).toBeGreaterThanOrEqual(MATCH_THRESHOLD);
    }
  });
});

describe("seriesAmountBand", () => {
  test("defaults to max(10%, 2 EUR)", () => {
    expect(seriesAmountBand(12.99)).toBe(2);
    expect(seriesAmountBand(850)).toBe(85);
  });
  test("widens to what the history actually varied", () => {
    expect(seriesAmountBand(40, [40, 52, 38])).toBeCloseTo(14.4);
  });
  test("an explicit band wins", () => {
    expect(seriesAmountBand(40, [], 1)).toBe(1);
  });
});

describe("assign", () => {
  test("two subscriptions at the same merchant pair by amount", () => {
    const bookings = [
      booking({ description: "APPLE.COM/BILL", amount: 10.99, date: "2026-11-03" }),
      booking({ description: "APPLE.COM/BILL", amount: 2.99, date: "2026-11-03" }),
    ];
    const expectations = [
      series({ descriptions: ["Apple iCloud"], amount: 2.99, date: "2026-11-02" }),
      series({ descriptions: ["Apple Music"], amount: 10.99, date: "2026-11-02" }),
    ];
    const result = assign(bookings, expectations);
    expect(result).toHaveLength(2);
    expect(result.find((a) => a.booking === 0)?.expectation).toBe(1);
    expect(result.find((a) => a.booking === 1)?.expectation).toBe(0);
  });

  test("never pairs one booking with two expectations", () => {
    const result = assign(
      [booking()],
      [series({ date: "2026-11-14" }), series({ date: "2026-11-17" })],
    );
    expect(result).toHaveLength(1);
    expect(result[0]!.expectation).toBe(1);
  });

  test("the closest booking wins the expectation", () => {
    const result = assign(
      [booking({ date: "2026-11-18" }), booking({ date: "2026-11-14" })],
      [series()],
    );
    expect(result).toEqual([{ booking: 1, expectation: 0, score: expect.any(Number) }]);
  });

  test("a custom scorer can veto pairs", () => {
    expect(assign([booking()], [series()], { score: () => null })).toEqual([]);
  });
});
