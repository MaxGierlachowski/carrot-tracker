import type OpenAI from "openai";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type { AiStatus } from "@/shared/types";

import type { JevConfig } from "./jev";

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
  jev: JevConfig | null = null,
) {
  return {
    jev,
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

describe("decide with Jev", () => {
  const jev: JevConfig = {
    apiKey: "k",
    model: "jev-latest",
    baseUrl: "https://jev.example",
    retryDelayMs: 0,
  };
  const litellm = async (body: Record<string, unknown>) => {
    const prompt = (body.messages as Array<{ content: string }>)[1]!.content;
    const ids = [...prompt.matchAll(/^(\d+)\. type:/gm)].map((m) => Number(m[1]));
    const results = ids.map((id) => ({
      id,
      category: "health",
      confidence: 0.9,
      merchant: null,
      domain: null,
      reason: "x",
    }));
    return { choices: [{ message: { content: JSON.stringify({ results }) } }] };
  };
  const jevAnswer = (choice: string, confidence: number) =>
    new Response(
      JSON.stringify({ model: "jev-latest", answers: { category: { choice, confidence } } }),
    );

  beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("Jev answers the open rows and LiteLLM is not asked", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jevAnswer("bills", 0.95)),
    );
    const create = vi.fn(litellm);
    const out = await decide(knowledge, rows, ai(create, "ok", jev));
    expect(create).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(out.aiStatus).toBe("ok");
    expect(out.decisions.find((d) => d.ref === "nothing")).toMatchObject({
      source: "ai",
      category: "bills",
      status: "suggested",
      model: "typesafe/jev-latest",
    });
  });

  test("rows Jev cannot answer go to LiteLLM", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) =>
        String(init.body).includes("Hans Meier")
          ? new Response("{}", { status: 500 })
          : jevAnswer("bills", 0.95),
      ),
    );
    const out = await decide(knowledge, rows, ai(litellm, "ok", jev));
    expect(out.aiStatus).toBe("ok");
    expect(out.decisions.find((d) => d.ref === "nothing")).toMatchObject({
      source: "ai",
      category: "health",
      model: "test-model",
    });
    expect(out.decisions.find((d) => d.ref === "brand")).toMatchObject({
      model: "typesafe/jev-latest",
    });
  });

  test("Jev alone failing: rows fall back and need review", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 503 })),
    );
    const out = await decide(knowledge, rows, ai(null, "ok", jev));
    expect(out.aiStatus).toBe("failed");
    expect(out.decisions.find((d) => d.ref === "brand")).toMatchObject({
      source: "brand",
      status: "review",
    });
  });

  test("an unsure Jev answer needs review", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jevAnswer("bills", 0.4)),
    );
    const out = await decide(knowledge, rows, ai(null, "ok", jev));
    expect(out.decisions.find((d) => d.ref === "nothing")).toMatchObject({
      source: "ai",
      status: "review",
    });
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
