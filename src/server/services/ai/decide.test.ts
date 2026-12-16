import { describe, expect, test } from "vitest";

import {
  avoidOther,
  byBrand,
  byFallback,
  byHistory,
  byKeyword,
  byRule,
  CategoryIndex,
  type ConfirmedRow,
  decision,
  ExamplePicker,
  indexHistory,
  indexRules,
  prepare,
  REVIEW_THRESHOLD,
  vote,
  withoutAi,
} from "./decide";

const defaults = new CategoryIndex([
  { name: "food", type: "expense" },
  { name: "transport", type: "expense" },
  { name: "shopping", type: "expense" },
  { name: "bills", type: "expense" },
  { name: "health", type: "expense" },
  { name: "groceries", type: "expense" },
  { name: "salary", type: "income" },
  { name: "refund", type: "income" },
]);

const row = (description: string, type: "expense" | "income" = "expense", remittance?: string) =>
  prepare({ ref: description, type, description, remittance, amount: 12.5 });

describe("prepare", () => {
  test("takes the merchant from the counterparty", () => {
    expect(row("Kartenzahlung REWE Markt GmbH Berlin 4711").merchant.key).toBe("rewe");
  });

  test("falls back to the remittance text when the counterparty is noise", () => {
    expect(row("4711 0815", "expense", "PayPal Europe S.a.r.l./NETFLIX").merchant.key).toBe(
      "netflix",
    );
  });
});

describe("rules", () => {
  const rules = indexRules([
    { type: "expense", merchantKey: "rewe", category: "groceries" },
    { type: "expense", merchantKey: "gone", category: "deleted-category" },
  ]);

  test("a rule decides, confirmed", () => {
    const d = byRule(row("REWE SAGT DANKE 0815"), rules, defaults)!;
    expect(d).toMatchObject({
      category: "groceries",
      source: "rule",
      status: "confirmed",
      categorySource: "manual",
      confidence: 1,
    });
  });

  test("rules are per direction", () => {
    expect(byRule(row("REWE Erstattung", "income"), rules, defaults)).toBeNull();
  });

  test("a rule pointing at a category that no longer exists is ignored", () => {
    expect(byRule(row("Gone"), rules, defaults)).toBeNull();
  });
});

describe("history vote", () => {
  test("one agreeing row is enough to suggest", () => {
    expect(vote(new Map([["food", 1]]))).toEqual({ category: "food", confidence: 0.85 });
  });

  test("more agreeing rows raise confidence, capped", () => {
    expect(vote(new Map([["food", 2]]))!.confidence).toBe(0.9);
    expect(vote(new Map([["food", 10]]))!.confidence).toBe(0.98);
  });

  test("a split vote falls below the review threshold", () => {
    const v = vote(
      new Map([
        ["food", 2],
        ["shopping", 2],
      ]),
    )!;
    expect(v.confidence).toBeLessThan(REVIEW_THRESHOLD);
  });

  test("an empty vote is no decision", () => {
    expect(vote(new Map())).toBeNull();
    expect(vote(new Map([["food", 0]]))).toBeNull();
  });

  test("votes across spellings of one merchant", () => {
    const confirmed: ConfirmedRow[] = [
      { ref: "a", type: "expense", description: "Backhaus Kraus 4711 Muenchen", category: "food" },
      {
        ref: "b",
        type: "expense",
        description: "Kartenzahlung Backhaus Kraus GmbH 21.03.2025",
        category: "food",
      },
    ];
    const d = byHistory(row("BACKHAUS KRAUS 0815"), indexHistory(confirmed), defaults)!;
    expect(d).toMatchObject({ category: "food", source: "history", status: "suggested" });
    expect(d.categorySource).toBe("merchant");
  });
});

describe("brand, keyword, fallback", () => {
  test("a curated brand suggests its default category", () => {
    expect(byBrand(row("SEPA-Lastschrift Vodafone GmbH Kd-Nr 1234"), defaults)).toMatchObject({
      category: "bills",
      source: "brand",
      categorySource: "merchant",
      status: "suggested",
    });
  });

  test("a brand hint that is not a category of this type is ignored", () => {
    expect(byBrand(row("REWE", "income"), defaults)).toBeNull();
  });

  test("keywords land in review", () => {
    expect(byKeyword(row("Stadt-Apotheke am Markt"), defaults)).toMatchObject({
      category: "health",
      source: "keyword",
      status: "review",
    });
  });

  test("the fallback is other, in review", () => {
    expect(byFallback(row("ZZZ"))).toMatchObject({
      category: "other",
      source: "fallback",
      status: "review",
      confidence: 0,
    });
  });

  test("withoutAi tries brand, then keyword, then fallback", () => {
    expect(withoutAi(row("Netflix.com"), defaults).source).toBe("brand");
    expect(withoutAi(row("Parkhaus Zentrum"), defaults).source).toBe("keyword");
    expect(withoutAi(row("Hans Meier"), defaults).source).toBe("fallback");
  });
});

describe("CategoryIndex", () => {
  test("knows the tracker's categories by type, case-insensitively", () => {
    expect(defaults.has("expense", "Groceries")).toBe(true);
    expect(defaults.has("income", "groceries")).toBe(false);
  });

  test("always accepts other", () => {
    expect(new CategoryIndex([]).has("income", "other")).toBe(true);
  });
});

describe("ExamplePicker", () => {
  const confirmed: ConfirmedRow[] = [
    { ref: "1", type: "expense", description: "REWE Markt GmbH", category: "groceries" },
    { ref: "2", type: "expense", description: "REWE SAGT DANKE", category: "groceries" },
    { ref: "3", type: "expense", description: "Baeckerei Mueller Wien", category: "food" },
    { ref: "4", type: "expense", description: "Vodafone GmbH", category: "bills" },
    { ref: "5", type: "income", description: "Baeckerei Mueller Erstattung", category: "refund" },
  ];
  const picker = new ExamplePicker(confirmed);

  test("an exact merchant match comes first and duplicates collapse", () => {
    const picked = picker.pick([row("Kartenzahlung REWE 4711")]);
    expect(picked[0]).toMatchObject({ category: "groceries" });
    expect(picked.filter((p) => p.category === "groceries")).toHaveLength(1);
  });

  test("similar spellings are found, other directions are not", () => {
    const picked = picker.pick([row("SumUp *Baeckerei Muller")]);
    expect(picked.map((p) => p.category)).toEqual(["food"]);
  });

  test("unrelated merchants get no examples", () => {
    expect(picker.pick([row("Zahnarztpraxis Dr. Weiss")])).toEqual([]);
  });
});

describe("avoidOther", () => {
  test("keeps an AI answer that is not other", () => {
    const r = row("Kartenzahlung REWE Markt GmbH");
    const ai = decision(r, "ai", "shopping", 0.9, "AI");
    expect(avoidOther(ai, r, defaults)).toBe(ai);
  });

  test("prefers the brand table over other, flagged for review", () => {
    const r = row("Kartenzahlung REWE Markt GmbH");
    const d = avoidOther(decision(r, "ai", "other", 0.9, "AI"), r, defaults);
    expect(d.category).not.toBe("other");
    expect(d.status).toBe("review");
  });

  test("keeps other when nothing knows better", () => {
    const r = row("Max Mustermann");
    const ai = decision(r, "ai", "other", 0.7, "AI");
    expect(avoidOther(ai, r, defaults).category).toBe("other");
  });
});
