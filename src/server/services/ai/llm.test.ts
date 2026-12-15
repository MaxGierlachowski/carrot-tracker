import type OpenAI from "openai";
import { afterEach, describe, expect, test, vi } from "vitest";

import { CategoryIndex, ExamplePicker, prepare } from "./decide";
import { AI_BATCH_SIZE, askModel, identifyMerchants } from "./llm";

type Create = (body: Record<string, unknown>) => Promise<unknown>;

function fakeClient(create: Create): OpenAI {
  return { chat: { completions: { create: vi.fn(create) } } } as unknown as OpenAI;
}

const reply = (content: string | null) => ({ choices: [{ message: { content } }] });

/** Answers every numbered row in the prompt with `category`. */
function answerAll(category: string, confidence = 0.92): Create {
  return async (body) => {
    const messages = body.messages as Array<{ content: string }>;
    const ids = [...messages[1]!.content.matchAll(/^(\d+)\. type:/gm)].map((m) => Number(m[1]));
    return reply(
      JSON.stringify({
        results: ids.map((id) => ({
          id,
          category,
          confidence,
          merchant: "Kaffeehaus Sperl",
          domain: "cafesperl.at",
          reason: "Cafe",
        })),
      }),
    );
  };
}

const categories = new CategoryIndex([
  { name: "food", type: "expense" },
  { name: "bills", type: "expense" },
  { name: "salary", type: "income" },
]);
const noExamples = new ExamplePicker([]);

const rows = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    prepare({
      ref: `r${i}`,
      type: "expense",
      description: `Kartenzahlung Cafe Sperl ${i} Wien`,
      amount: 4.5,
    }),
  );

afterEach(() => vi.restoreAllMocks());

describe("askModel", () => {
  test("decides every row, with the model's merchant name and domain", async () => {
    const client = fakeClient(answerAll("food"));
    const out = await askModel({ client, model: "m1" }, rows(3), categories, noExamples);
    expect(out).toMatchObject({ unanswered: 0, failedBatches: 0, batches: 1 });
    const d = out.decisions.get("r0")!;
    expect(d).toMatchObject({
      category: "food",
      source: "ai",
      categorySource: "ai",
      status: "suggested",
      model: "m1",
    });
    expect(d.merchant).toMatchObject({ name: "Kaffeehaus Sperl", domain: "cafesperl.at" });
  });

  test("asks for strict JSON with the categories as an enum", async () => {
    const create = vi.fn(answerAll("food"));
    await askModel({ client: fakeClient(create), model: "m2" }, rows(1), categories, noExamples);
    const format = create.mock.calls[0]![0].response_format as {
      type: string;
      json_schema: {
        schema: {
          properties: { results: { items: { properties: { category: { enum: string[] } } } } };
        };
      };
    };
    expect(format.type).toBe("json_schema");
    expect(format.json_schema.schema.properties.results.items.properties.category.enum).toEqual(
      expect.arrayContaining(["food", "bills", "salary", "other"]),
    );
  });

  test("falls back to json_object when the server rejects json_schema, and remembers", async () => {
    const formats: string[] = [];
    const create: Create = async (body) => {
      const format = (body.response_format as { type: string }).type;
      formats.push(format);
      if (format === "json_schema") {
        throw Object.assign(new Error("response_format json_schema is not supported"), {
          status: 400,
        });
      }
      return answerAll("food")(body);
    };
    const client = fakeClient(create);
    const first = await askModel({ client, model: "old-model" }, rows(1), categories, noExamples);
    await askModel({ client, model: "old-model" }, rows(1), categories, noExamples);
    expect(first.decisions.size).toBe(1);
    expect(formats).toEqual(["json_schema", "json_object", "json_object"]);
  });

  test("batches large inputs", async () => {
    const create = vi.fn(answerAll("food"));
    const out = await askModel(
      { client: fakeClient(create), model: "m3" },
      rows(AI_BATCH_SIZE * 2 + 1),
      categories,
      noExamples,
    );
    expect(create).toHaveBeenCalledTimes(3);
    expect(out.decisions.size).toBe(AI_BATCH_SIZE * 2 + 1);
  });

  test("a failed request is counted, not thrown, and its text is not logged", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const client = fakeClient(async () => {
      throw Object.assign(new Error("Kartenzahlung Cafe Sperl leaked?"), { status: 503 });
    });
    const out = await askModel({ client, model: "m4" }, rows(2), categories, noExamples);
    expect(out).toMatchObject({ failedBatches: 1, batches: 1, unanswered: 2 });
    expect(out.decisions.size).toBe(0);
    expect(warn.mock.calls.flat().join(" ")).not.toContain("Sperl");
  });

  test("invalid categories leave rows unanswered", async () => {
    const client = fakeClient(answerAll("salary"));
    const out = await askModel({ client, model: "m5" }, rows(2), categories, noExamples);
    expect(out.unanswered).toBe(2);
    expect(out.failedBatches).toBe(1);
  });

  test("low confidence lands in review", async () => {
    const client = fakeClient(answerAll("bills", 0.55));
    const out = await askModel({ client, model: "m6" }, rows(1), categories, noExamples);
    expect(out.decisions.get("r0")!.status).toBe("review");
  });

  test("a brand-table merchant keeps its curated identity", async () => {
    const client = fakeClient(answerAll("food"));
    const rewe = prepare({ ref: "x", type: "expense", description: "REWE SAGT DANKE", amount: 3 });
    const out = await askModel({ client, model: "m7" }, [rewe], categories, noExamples);
    expect(out.decisions.get("x")!.merchant).toMatchObject({ name: "REWE", domain: "rewe.de" });
  });

  test("nothing to ask, nothing sent", async () => {
    const create = vi.fn(answerAll("food"));
    const out = await askModel(
      { client: fakeClient(create), model: "m" },
      [],
      categories,
      noExamples,
    );
    expect(create).not.toHaveBeenCalled();
    expect(out.batches).toBe(0);
  });
});

describe("identifyMerchants", () => {
  test("maps answers back to the texts, null where the model had none", async () => {
    const client = fakeClient(async () =>
      reply(
        JSON.stringify({
          results: [{ id: 1, merchant: "Backhaus Kraus", domain: "backhaus-kraus.de" }],
        }),
      ),
    );
    const out = await identifyMerchants({ client, model: "m" }, ["Backhaus Kraus", "Hans Meier"]);
    expect(out).toEqual([{ name: "Backhaus Kraus", domain: "backhaus-kraus.de" }, null]);
  });

  test("a failing model yields nulls", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const client = fakeClient(async () => {
      throw new Error("down");
    });
    expect(await identifyMerchants({ client, model: "m" }, ["a"])).toEqual([null]);
  });
});
