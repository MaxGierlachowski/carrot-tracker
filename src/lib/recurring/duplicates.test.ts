import { describe, expect, test } from "vitest";

import { type AuditRow, type AuditTemplate, findDuplicates, offGridRows } from "./duplicates";
import { schedule } from "./schedule";

const netflix: AuditTemplate = {
  id: "tpl000000000001",
  type: "expense",
  description: "Netflix",
  amount: 12.99,
  schedule: schedule({ frequency: "monthly", startDate: "2026-07-14" }),
  toleranceDays: null,
  amountTolerance: null,
};

let seq = 0;
const row = (over: Partial<AuditRow>): AuditRow => ({
  id: `row${String(++seq).padStart(12, "0")}`,
  date: "2026-08-14",
  amount: 12.99,
  type: "expense",
  description: "Netflix",
  category: "entertainment",
  recurringId: netflix.id,
  posted: false,
  ...over,
});

describe("findDuplicates", () => {
  test("a late booking added next to the projection (old matcher scored 69)", () => {
    const projected = row({});
    const booking = row({
      date: "2026-08-16",
      description: "NETFLIX INTERNATIONAL B.V.",
      recurringId: null,
      posted: true,
      category: "other",
    });
    const [pair] = findDuplicates(netflix, [projected, booking]);
    expect(pair).toMatchObject({ postedWasLoose: true });
    expect(pair!.projected.id).toBe(projected.id);
    expect(pair!.posted.id).toBe(booking.id);
  });

  test("a converted off-grid history: bank row on the 16th, phantom on the 14th", () => {
    const phantom = row({ date: "2026-09-14" });
    const real = row({ date: "2026-09-16", description: "PAYPAL /NETFLIX", posted: true });
    const pairs = findDuplicates(netflix, [phantom, real]);
    expect(pairs).toHaveLength(1);
    expect(pairs[0]!.postedWasLoose).toBe(false);
  });

  test("never pairs a generated row with an unrelated booking of the same amount", () => {
    const projected = row({});
    const other = row({ description: "Kino Cineplexx", recurringId: null, posted: true });
    expect(findDuplicates(netflix, [projected, other])).toEqual([]);
  });

  test("a projection without any booking is not a duplicate (Dauerauftrag without sync)", () => {
    expect(findDuplicates(netflix, [row({}), row({ date: "2026-09-14" })])).toEqual([]);
  });

  test("one booking resolves one projection only", () => {
    const pairs = findDuplicates(netflix, [
      row({ date: "2026-08-14" }),
      row({ date: "2026-08-14", id: "dup000000000001" }),
      row({ date: "2026-08-15", posted: true }),
    ]);
    expect(pairs).toHaveLength(1);
  });
});

describe("offGridRows", () => {
  test("lists booked rows off the schedule's dates", () => {
    const rows = [
      row({ date: "2026-08-14", posted: true }),
      row({ date: "2026-09-16", posted: true }),
      row({ date: "2026-10-14" }),
    ];
    expect(offGridRows(netflix, rows).map((r) => r.date)).toEqual(["2026-09-16"]);
  });
});
