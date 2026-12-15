import type OpenAI from "openai";
import { describe, expect, test, vi } from "vitest";

import type { AiStatus } from "@/shared/types";

// The client module validates the server environment on load.
vi.mock("./client", () => ({ getTrackerAi: vi.fn(), createClient: vi.fn(), serverAi: {} }));
vi.mock("../../db/pb", () => ({ getAdminPb: vi.fn() }));

const { combineStatus, decide } = await import("./pipeline");
const { CategoryIndex, ExamplePicker, indexHistory, indexRules } = await import("./decide");

const knowledge = {
  categories: new CategoryIndex([
    { name: "food", type: "expense" },
    { name: "groceries", type: "expense" },
    { name: "bills", type: "expense" },
    { name: "health", type: "expense" },
    { name: "salary", type: "income" },
  ]),
  rules: indexRules([{ type: "expense", merchantKey: "rewe", category: "groceries" }]),
  history: indexHistory([
    { ref: "h1", type: "expense", description: "Backhaus Kraus 4711", category: "food" },
  ]),
  examples: new ExamplePicker([]),
};

const rows = [
  {
    ref: "rule",
    type: "expense" as const,
    description: "Kartenzahlung REWE Markt GmbH Berlin 4711",
    amount: 23.4,
  },
  { ref: "history", type: "expense" as const, description: "BACKHAUS KRAUS 0815", amount: 3.2 },
  {
    ref: "brand",
    type: "expense" as const,
    description: "SEPA-Lastschrift Vodafone GmbH Kd-Nr 1234",
    amount: 39.99,
  },
  { ref: "keyword", type: "expense" as const, description: "Stadt-Apotheke am Markt", amount: 8.1 },
  { ref: "nothing", type: "expense" as const, description: "Hans Meier", amount: 50 },
];

function ai(
  create: ((body: Record<string, unknown>) => Promise<unknown>) | null,
  status: AiStatus = "ok",
) {
  return {
    client: create
      ? ({ chat: { completions: { create: vi.fn(create) } } } as unknown as OpenAI)
      : null,
    model: "test-model",
    customInstructions: null,
    status,
  };
}

const sources = (decisions: Array<{ ref: string; source: string }>) =>
  Object.fromEntries(decisions.map((d) => [d.ref, d.source]));

describe("decide", () => {
  test("without AI: rule, history, brand, keyword, fallback", async () => {
    const out = await decide(knowledge, rows, ai(null, "disabled"));
    expect(out.aiStatus).toBe("disabled");
    expect(sources(out.decisions)).toEqual({
      rule: "rule",
      history: "history",
      brand: "brand",
      keyword: "keyword",
      nothing: "fallback",
    });
    expect(out.decisions[0]).toMatchObject({ category: "groceries", status: "confirmed" });
  });

  test("only rows rules and history could not settle reach the model", async () => {
    const asked: string[] = [];
    const out = await decide(
      knowledge,
      rows,
      ai(async (body) => {
        const prompt = (body.messages as Array<{ content: string }>)[1]!.content;
        asked.push(prompt);
        const ids = [...prompt.matchAll(/^(\d+)\. type:/gm)].map((m) => Number(m[1]));
        return {
          choices: [
            {
              message: {
                content: JSON.stringify({
                  results: ids.map((id) => ({
                    id,
                    category: "bills",
                    confidence: 0.95,
                    merchant: null,
                    domain: null,
                    reason: "x",
                  })),
                }),
              },
            },
          ],
        };
      }),
    );
    expect(asked).toHaveLength(1);
    expect(asked[0]).not.toContain("REWE");
    expect(asked[0]).not.toContain("BACKHAUS");
    expect(out.aiStatus).toBe("ok");
    expect(sources(out.decisions)).toMatchObject({
      rule: "rule",
      history: "history",
      brand: "ai",
      keyword: "ai",
      nothing: "ai",
    });
  });

  test("when the model fails, rows fall back and need review", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const out = await decide(
      knowledge,
      rows,
      ai(async () => {
        throw Object.assign(new Error("timeout"), { status: 504 });
      }),
    );
    expect(out.aiStatus).toBe("failed");
    const brand = out.decisions.find((d) => d.ref === "brand")!;
    expect(brand).toMatchObject({ source: "brand", category: "bills", status: "review" });
    expect(out.decisions.find((d) => d.ref === "nothing")).toMatchObject({
      category: "other",
      status: "review",
    });
    // A rule is still a rule.
    expect(out.decisions[0]!.status).toBe("confirmed");
  });

  test("nothing left for the model: skipped", async () => {
    const create = vi.fn();
    const out = await decide(knowledge, rows.slice(0, 2), ai(create));
    expect(create).not.toHaveBeenCalled();
    expect(out.aiStatus).toBe("skipped");
  });
});

describe("combineStatus", () => {
  test.each([
    ["skipped", "ok", "ok"],
    ["ok", "partial", "partial"],
    ["ok", "failed", "partial"],
    ["failed", "failed", "failed"],
    ["disabled", "ok", "disabled"],
  ] as const)("%s + %s = %s", (a, b, expected) => {
    expect(combineStatus(a, b)).toBe(expected);
  });
});
