import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { CategoryIndex, ExamplePicker, prepare } from "./decide";
import { askJev, type JevConfig, type JevRequest, runnerUpForOther } from "./jev";

const config: JevConfig = {
  apiKey: "ts-key",
  model: "jev-latest",
  baseUrl: "https://jev.example/",
  retryDelayMs: 0,
};

const categories = new CategoryIndex([
  { name: "Food", type: "expense" },
  { name: "bills", type: "expense" },
  { name: "pets", type: "expense", description: "Futter und Tierarzt" },
  { name: "salary", type: "income" },
]);

const examples = new ExamplePicker([
  { ref: "c1", type: "expense", description: "Fressnapf Filiale 0815 Wien", category: "pets" },
  { ref: "c2", type: "income", description: "Fressnapf Filiale 0815 Wien", category: "salary" },
]);

const row = prepare({
  ref: "r1",
  type: "expense",
  description: "FRESSNAPF FILIALE 4711 GRAZ",
  remittance: "Kartenzahlung 12.12.",
  amount: 31.5,
  date: "2026-12-12 00:00:00.000Z",
  account: "Girokonto",
});

const answer = (choice: string, confidence: number | null, extra: Record<string, unknown> = {}) =>
  new Response(
    JSON.stringify({
      model: "jev-2026-11",
      answers: {
        category: { type: "choice", choice, confidence, probabilities: { [choice]: 0.9 } },
      },
      usage: { input_tokens: 120, output_tokens: 1 },
      ...extra,
    }),
    { status: 200 },
  );

const status = (code: number) => new Response(JSON.stringify({ detail: "x" }), { status: code });

let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;
let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchMock);
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const sent = (i = 0) => JSON.parse(fetchMock.mock.calls[i]![1]!.body as string) as JevRequest;

describe("askJev", () => {
  test("sends one choice question per row with the tracker's categories for its direction", async () => {
    fetchMock.mockResolvedValue(answer("pets", 0.93));
    await askJev(
      { ...config, customInstructions: "Tierbedarf ist pets" },
      [row],
      categories,
      examples,
    );

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://jev.example/v1/systemone");
    expect(init!.method).toBe("POST");
    expect(init!.headers).toMatchObject({ Authorization: "Bearer ts-key" });

    const body = sent();
    expect(body.model).toBe("jev-latest");
    expect(body.state).toContain("direction: expense");
    expect(body.state).toContain("amount: -31.50");
    expect(body.state).toContain("merchant: Fressnapf");
    expect(body.state).toContain("counterparty: FRESSNAPF FILIALE 4711 GRAZ");
    expect(body.state).toContain("remittance: Kartenzahlung 12.12.");
    expect(body.state).toContain("account: Girokonto");
    expect(body.state).toContain("date: 2026-12-12");

    const q = body.questions.category!;
    expect(q.type).toBe("choice");
    // Lowercase keys, expense only, "other" always there.
    expect(Object.keys(q.criteria).sort()).toEqual(["bills", "food", "other", "pets"]);
    expect(q.criteria.pets).toBe("pets: Futter und Tierarzt");
    expect(q.criteria.food).toMatch(/^Food: Supermärkte/);
    // Only same-direction confirmed rows become examples.
    expect(q.instructions).toContain("- Fressnapf -> pets");
    expect(q.instructions).not.toContain("salary");
    expect(q.instructions).toContain("Notes from the user: Tierbedarf ist pets");
  });

  test("turns the answer into an ai decision with a provider marker", async () => {
    fetchMock.mockResolvedValue(answer("pets", 0.93));
    const out = await askJev(config, [row], categories, examples);
    expect(out).toMatchObject({ unanswered: 0, failedBatches: 0, batches: 1 });
    expect(out.decisions.get("r1")).toMatchObject({
      category: "pets",
      source: "ai",
      confidence: 0.93,
      status: "suggested",
      model: "typesafe/jev-2026-11",
    });
  });

  test("confidence below the review threshold needs review", async () => {
    fetchMock.mockResolvedValue(answer("pets", 0.55));
    const out = await askJev(config, [row], categories, examples);
    expect(out.decisions.get("r1")).toMatchObject({ confidence: 0.55, status: "review" });
  });

  test("without a confidence, the chosen option's probability counts", async () => {
    fetchMock.mockResolvedValue(answer("pets", null));
    const out = await askJev(config, [row], categories, examples);
    expect(out.decisions.get("r1")).toMatchObject({ confidence: 0.9, status: "suggested" });
  });

  test("a choice outside the criteria is no answer", async () => {
    fetchMock.mockResolvedValue(answer("salary", 0.99));
    const out = await askJev(config, [row], categories, examples);
    expect(out.decisions.size).toBe(0);
    expect(out).toMatchObject({ unanswered: 1, failedBatches: 1 });
  });

  test("a malformed body is no answer", async () => {
    fetchMock.mockResolvedValue(new Response("not json", { status: 200 }));
    const out = await askJev(config, [row], categories, examples);
    expect(out.unanswered).toBe(1);
  });

  test("retries a 429 or 5xx once", async () => {
    fetchMock.mockResolvedValueOnce(status(429)).mockResolvedValueOnce(answer("pets", 0.9));
    const ok = await askJev(config, [row], categories, examples);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(ok.decisions.size).toBe(1);

    fetchMock.mockReset().mockResolvedValue(status(503));
    const failed = await askJev(config, [row], categories, examples);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(failed.unanswered).toBe(1);
  });

  test("does not retry other errors", async () => {
    fetchMock.mockResolvedValue(status(422));
    const out = await askJev(config, [row], categories, examples);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(out.unanswered).toBe(1);
  });

  test("gives up on a slow request and never logs transaction text", async () => {
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason));
        }),
    );
    const out = await askJev({ ...config, timeoutMs: 20 }, [row], categories, examples);
    expect(out.unanswered).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith("[ai] Jev categorization failed (timeout)");
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/fressnapf|girokonto/i);
  });

  test("answers many rows, at most six at a time", async () => {
    let inFlight = 0;
    let peak = 0;
    fetchMock.mockImplementation(async () => {
      peak = Math.max(peak, ++inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      return answer("bills", 0.9);
    });
    const rows = Array.from({ length: 15 }, (_, i) => ({ ...row, ref: `r${i}` }));
    const out = await askJev(config, rows, categories, examples);
    expect(out.decisions.size).toBe(15);
    expect(peak).toBe(6);
  });
});

describe("runnerUpForOther", () => {
  const criteria = { food: "", bills: "", other: "" };

  test("takes the best real category Jev gave a fair chance", () => {
    const pick = runnerUpForOther(
      { choice: "other", probabilities: { other: 0.5, food: 0.3, bills: 0.2 } },
      criteria,
    );
    expect(pick).toMatchObject({ choice: "food", confidence: 0.3 });
  });

  test("ignores noise and names outside the criteria", () => {
    expect(
      runnerUpForOther(
        { choice: "other", probabilities: { other: 0.9, food: 0.05, travel: 0.4 } },
        criteria,
      ),
    ).toBeNull();
  });

  test("leaves a real choice alone", () => {
    expect(
      runnerUpForOther({ choice: "food", probabilities: { bills: 0.4 } }, criteria),
    ).toBeNull();
  });
});
