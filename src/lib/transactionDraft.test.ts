import { describe, expect, it, vi } from "vitest";

import type { ApiClient } from "./api-client";
import { draftProblem, draftReducer, emptyDraft, saveDraft } from "./transactionDraft";

function fakeClient() {
  const post = vi.fn(async (path: string) => (path === "/api/transactions" ? { id: "t1" } : {}));
  return { client: { post } as unknown as ApiClient, post };
}

const filled = { ...emptyDraft(), amount: "42,90", description: "REWE", date: "2026-12-16" };

describe("draftProblem", () => {
  it("accepts a complete draft", () => {
    expect(draftProblem(filled, false)).toBeNull();
  });

  it("asks for an amount, a description and an account in that order", () => {
    expect(draftProblem({ ...filled, amount: "0" }, true)).toMatch(/amount/);
    expect(draftProblem({ ...filled, description: " " }, true)).toMatch(/description/);
    expect(draftProblem(filled, true)).toMatch(/account/);
  });

  it("rejects a series that ends before it starts", () => {
    const series = { ...filled, isRecurring: true, endDate: "2026-01-01" };
    expect(draftProblem(series, false)).toMatch(/end/);
  });
});

describe("draftReducer", () => {
  it("keeps date and account for the next booking", () => {
    const next = draftReducer({ ...filled, accountId: "a1" }, { type: "next" });
    expect(next).toMatchObject({
      amount: "",
      description: "",
      date: "2026-12-16",
      accountId: "a1",
    });
  });
});

describe("saveDraft", () => {
  it("saves a booking and hands an uncategorized one to the pipeline", async () => {
    const { client, post } = fakeClient();
    await expect(saveDraft(client, "expense", filled)).resolves.toMatchObject({
      id: expect.any(String),
    });
    expect(post).toHaveBeenNthCalledWith(1, "/api/transactions", {
      type: "expense",
      description: "REWE",
      amount: 42.9,
      category: "other",
      accountId: null,
      date: "2026-12-16",
      categorySource: "keyword",
      surpriseUntil: null,
    });
    expect(post).toHaveBeenNthCalledWith(2, "/api/ai/categorize", { transactionIds: ["t1"] });
  });

  it("saves a repeating draft as a series", async () => {
    const { client, post } = fakeClient();
    const draft = { ...filled, category: "food", isRecurring: true, interval: "2" };
    await expect(saveDraft(client, "expense", draft)).resolves.toBeNull();
    expect(post).toHaveBeenCalledOnce();
    expect(post).toHaveBeenCalledWith(
      "/api/recurring",
      expect.objectContaining({ frequency: "monthly", interval: 2, startDate: "2026-12-16" }),
    );
  });
});
