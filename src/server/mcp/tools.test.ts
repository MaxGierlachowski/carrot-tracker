import { describe, expect, it, vi } from "vitest";

// The tools import the PocketBase client factories and the AI client, which
// validate the server environment on load; nothing here talks to either.
vi.mock("../db/pb", () => ({ getAdminPb: vi.fn(), getPbAsUser: vi.fn() }));
vi.mock("../services/ai/client", () => ({
  getTrackerAi: vi.fn(),
  createClient: vi.fn(),
  serverAi: { baseUrl: null, apiKey: null, model: null },
}));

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
    expect(destructive).toEqual(expect.arrayContaining(["delete_transaction", "delete_recurring"]));
  });

  it("reject a malformed id before touching the database", () => {
    const del = coreTools.find((t) => t.name === "delete_transaction")!;
    expect(del.input.safeParse({ id: "../../etc" }).success).toBe(false);
    expect(del.input.safeParse({ id: "abcdefghijklmno" }).success).toBe(true);
  });
});
