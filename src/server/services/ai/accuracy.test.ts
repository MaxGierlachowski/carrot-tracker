import { describe, expect, test } from "vitest";

import type { LogEntry } from "@/server/repositories/categorizationLog";

import { accuracyStats } from "./accuracy";

let n = 0;
const entry = (over: Partial<LogEntry>): LogEntry => ({
  id: `log${n}`,
  transactionId: `tx${n++}`,
  category: "food",
  confidence: 0.9,
  reason: "Supermarket",
  model: "m",
  correctedCategory: null,
  source: "ai",
  created: "2026-12-01 10:00:00.000Z",
  ...over,
});

describe("accuracyStats", () => {
  test("counts only AI predictions", () => {
    const stats = accuracyStats([
      entry({}),
      entry({ correctedCategory: "shopping" }),
      entry({ source: "rule" }),
      entry({ source: "keyword", correctedCategory: "bills" }),
      entry({ source: "history" }),
    ]);
    expect(stats.summary).toMatchObject({ total: 2, correct: 1, corrected: 1, accuracy: 50 });
    expect(stats.bySource).toEqual({ ai: 2, rule: 1, keyword: 1, history: 1 });
  });

  test("a correction to the same category is not a miss", () => {
    expect(accuracyStats([entry({ correctedCategory: "food" })]).summary.accuracy).toBe(100);
  });

  test("legacy entries without a source: keyword fallbacks are excluded", () => {
    const stats = accuracyStats([
      entry({ source: null }),
      entry({ source: null, reason: "AI unavailable, keyword-based fallback" }),
      entry({ source: null, reason: "User-set category — preserved by CEO rule" }),
    ]);
    expect(stats.summary.total).toBe(1);
  });

  test("groups by day", () => {
    const stats = accuracyStats([
      entry({ created: "2026-12-02 08:00:00.000Z" }),
      entry({ created: "2026-12-01 08:00:00.000Z", correctedCategory: "bills" }),
    ]);
    expect(stats.series.map((p) => [p.date, p.accuracy])).toEqual([
      ["2026-12-01", 0],
      ["2026-12-02", 100],
    ]);
  });

  test("empty", () => {
    expect(accuracyStats([]).summary).toMatchObject({ total: 0, accuracy: 0 });
  });
});
