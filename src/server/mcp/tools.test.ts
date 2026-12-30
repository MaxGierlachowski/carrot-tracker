import type PocketBase from "pocketbase";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Budget } from "@/shared/types";

// The tools import the PocketBase client factories and the AI client, which
// validate the server environment on load; nothing here talks to either.
vi.mock("../db/pb", () => ({ getAdminPb: vi.fn(), getPbAsUser: vi.fn() }));
vi.mock("../services/ai/client", () => ({
  getTrackerAi: vi.fn(),
  createClient: vi.fn(),
  serverAi: { baseUrl: null, apiKey: null, model: null },
}));

vi.mock("../repositories/categories", () => ({
  listForTracker: vi.fn(async () => [{ name: "shopping" }, { name: "food" }]),
}));
vi.mock("../repositories/budgets", () => ({
  getInTracker: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("../services/budgets", () => ({
  listSummaries: vi.fn(),
  detail: vi.fn(async (_pb, _tracker, budget) => ({ budget, status: {}, transactions: [] })),
}));

const budgetsRepo = await import("../repositories/budgets");
const { coreTools } = await import("./tools");
const { inputJsonSchema } = await import("./protocol");

describe("mcp tools", () => {
  it("have unique snake_case names", () => {
    const names = coreTools.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[a-z][a-z_]+$/);
  });

  it("all describe their input as a JSON Schema object", () => {
    for (const tool of coreTools) {
      const schema = inputJsonSchema(tool.input);
      expect(schema.type, tool.name).toBe("object");
      expect(tool.description.length, tool.name).toBeGreaterThan(20);
    }
  });

  it("mark destructive tools so clients can ask before running them", () => {
    const destructive = coreTools.filter((t) => t.annotations?.destructiveHint).map((t) => t.name);
    expect(destructive).toEqual(
      expect.arrayContaining(["delete_transaction", "delete_recurring", "delete_budget"]),
    );
  });

  it("reject a malformed id before touching the database", () => {
    const del = coreTools.find((t) => t.name === "delete_transaction")!;
    expect(del.input.safeParse({ id: "../../etc" }).success).toBe(false);
    expect(del.input.safeParse({ id: "abcdefghijklmno" }).success).toBe(true);
  });
});

describe("mcp budget tools", () => {
  const ctx = { pb: {} as PocketBase, userId: "user", trackerId: "tracker" };
  const id = "abcdefghijklmno";
  const budget = { id, title: "Shopping", period: "monthly", startDate: null, endDate: null };
  const run = (name: string, args: unknown) => {
    const tool = coreTools.find((t) => t.name === name)!;
    return tool.run(tool.input.parse(args), ctx);
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(budgetsRepo.create).mockResolvedValue(budget as Budget);
    vi.mocked(budgetsRepo.update).mockResolvedValue(budget as Budget);
    vi.mocked(budgetsRepo.getInTracker).mockResolvedValue(budget as Budget);
  });

  it("creates a monthly budget with the web form's defaults", async () => {
    const args = { title: "Shopping", amount: 200, period: "monthly", categories: ["Shopping"] };
    await run("create_budget", args);
    expect(budgetsRepo.create).toHaveBeenCalledWith(ctx.pb, "user", "tracker", {
      title: "Shopping",
      amount: 200,
      period: "monthly",
      startDate: null,
      endDate: null,
      categories: ["shopping"],
      askOnMatch: true,
      notifyEach: true,
      warnAt: 80,
    });
  });

  it("refuses unknown categories and a range without dates", async () => {
    const base = { title: "Trip", amount: 200 };
    await expect(
      run("create_budget", { ...base, period: "monthly", categories: ["shoping"] }),
    ).rejects.toThrow("Unknown expense category");
    await expect(run("create_budget", { ...base, period: "range" })).rejects.toThrow("date range");
    await expect(run("update_budget", { id, period: "range" })).rejects.toThrow("date range");
    expect(budgetsRepo.create).not.toHaveBeenCalled();
    expect(budgetsRepo.update).not.toHaveBeenCalled();
  });

  it("leaves categories alone when an edit does not name them", async () => {
    await run("update_budget", { id, amount: 250 });
    const [, , changes] = vi.mocked(budgetsRepo.update).mock.calls[0]!;
    expect(changes).toMatchObject({ amount: 250 });
    expect(changes.categories).toBeUndefined();
  });

  it("does not touch a budget of another tracker", async () => {
    vi.mocked(budgetsRepo.getInTracker).mockResolvedValue(null);
    await expect(run("delete_budget", { id })).rejects.toThrow("No budget");
    expect(budgetsRepo.remove).not.toHaveBeenCalled();
  });
});
