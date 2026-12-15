import { describe, expect, it } from "vitest";
import * as z from "zod/v4";

import { createMcpServer, type McpTool, ToolError } from "./protocol";

interface Ctx {
  userId: string;
}

const echo: McpTool<Ctx, z.ZodType> = {
  name: "echo",
  title: "Echo",
  description: "Echoes its input",
  input: z.object({ text: z.string().min(1), times: z.number().int().default(1) }),
  async run(args: { text: string; times: number }, ctx: Ctx) {
    return { text: args.text.repeat(args.times), user: ctx.userId };
  },
};

const failing: McpTool<Ctx, z.ZodType> = {
  name: "fail",
  title: "Fail",
  description: "Always fails",
  input: z.object({}),
  async run() {
    throw new ToolError("Nope, and here is why");
  },
};

const crashing: McpTool<Ctx, z.ZodType> = {
  name: "crash",
  title: "Crash",
  description: "Throws something unexpected",
  input: z.object({}),
  async run() {
    throw new Error("database password is hunter2");
  },
};

const server = createMcpServer<Ctx>({
  info: { name: "test", version: "0.0.1", instructions: "hi" },
  tools: [echo, failing, crashing],
});

const ctx: Ctx = { userId: "u1" };

async function post(body: unknown) {
  const res = await server.handlePost(
    new Request("http://x/api/mcp", { method: "POST", body: JSON.stringify(body) }),
    ctx,
  );
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

describe("mcp protocol", () => {
  it("negotiates a supported protocol version", async () => {
    const { body } = await post({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t" } },
    });
    expect(body.result.protocolVersion).toBe("2025-06-18");
    expect(body.result.capabilities.tools).toBeDefined();
    expect(body.result.serverInfo.name).toBe("test");
  });

  it("falls back to its newest version for an unknown one", async () => {
    const { body } = await post({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "1999-01-01" },
    });
    expect(body.result.protocolVersion).toBe("2025-11-25");
  });

  it("answers notifications with 202 and no body", async () => {
    const { status, body } = await post({ jsonrpc: "2.0", method: "notifications/initialized" });
    expect(status).toBe(202);
    expect(body).toBeNull();
  });

  it("lists tools with a JSON Schema for their input", async () => {
    const { body } = await post({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const tool = body.result.tools.find((t: { name: string }) => t.name === "echo");
    expect(tool.inputSchema.type).toBe("object");
    expect(tool.inputSchema.properties.text.type).toBe("string");
    expect(tool.inputSchema.required).toEqual(["text"]);
    expect(tool.inputSchema.$schema).toBeUndefined();
  });

  it("calls a tool with validated, defaulted arguments and the request context", async () => {
    const { body } = await post({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "echo", arguments: { text: "ab", times: 2 } },
    });
    expect(body.result.isError).toBeUndefined();
    expect(JSON.parse(body.result.content[0].text)).toEqual({ text: "abab", user: "u1" });
  });

  it("reports invalid arguments as a tool error the model can read", async () => {
    const { body } = await post({
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "echo", arguments: { text: "" } },
    });
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0].text).toMatch(/^Invalid arguments: text/);
  });

  it("passes a ToolError's message through", async () => {
    const { body } = await post({
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: { name: "fail" },
    });
    expect(body.result).toEqual({
      content: [{ type: "text", text: "Nope, and here is why" }],
      isError: true,
    });
  });

  it("hides the message of an unexpected error", async () => {
    const { body } = await post({
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: { name: "crash" },
    });
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0].text).not.toContain("hunter2");
  });

  it("rejects an unknown tool and an unknown method", async () => {
    const unknownTool = await post({
      jsonrpc: "2.0",
      id: 7,
      method: "tools/call",
      params: { name: "nope" },
    });
    expect(unknownTool.body.error.code).toBe(-32602);
    const unknownMethod = await post({ jsonrpc: "2.0", id: 8, method: "resources/list" });
    expect(unknownMethod.body.error.code).toBe(-32601);
  });

  it("handles a batch and answers a parse error with 400", async () => {
    const { body } = await post([
      { jsonrpc: "2.0", id: 1, method: "ping" },
      { jsonrpc: "2.0", method: "notifications/initialized" },
    ]);
    expect(body).toEqual([{ jsonrpc: "2.0", id: 1, result: {} }]);

    const res = await server.handlePost(
      new Request("http://x/api/mcp", { method: "POST", body: "{nope" }),
      ctx,
    );
    expect(res.status).toBe(400);
  });
});
