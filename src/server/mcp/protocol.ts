/**
 * A minimal Model Context Protocol server over Streamable HTTP, stateless.
 *
 * Carrot Tracker only exposes tools, and every tool call is a self-contained
 * request/response, so the server needs none of the session, SSE or
 * resumability machinery of the official SDK -- which would also pull Express
 * and Hono into the server bundle. Each POST carries one JSON-RPC message (or,
 * for older clients, a batch) and is answered with plain JSON, which the spec
 * allows in place of an event stream.
 *
 * Spec: https://modelcontextprotocol.io/specification/2025-06-18/basic/transports
 */
import * as z from "zod/v4";

/** Newest first. The client's version is echoed back when we support it. */
export const SUPPORTED_PROTOCOL_VERSIONS = [
  "2025-11-25",
  "2025-06-18",
  "2025-03-26",
  "2024-11-05",
] as const;

export interface ToolAnnotations {
  title?: string;
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
}

export interface McpTool<Ctx, S extends z.ZodType = z.ZodType> {
  name: string;
  title: string;
  description: string;
  input: S;
  annotations?: ToolAnnotations;
  /** A method, not a property, so a list can hold tools with different schemas. */
  run(args: z.infer<S>, ctx: Ctx): Promise<unknown>;
}

export interface ServerInfo {
  name: string;
  title?: string;
  version: string;
  instructions?: string;
}

/** An error whose message is safe and useful to show the model. */
export class ToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ToolError";
  }
}

type JsonRpcId = string | number;

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: JsonRpcId | null;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: JsonRpcId | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;
const INTERNAL_ERROR = -32603;

const JSON_HEADERS = { "Content-Type": "application/json" } as const;

function rpcError(id: JsonRpcId | null, code: number, message: string): JsonRpcResponse {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function isRequest(value: unknown): value is JsonRpcRequest {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return v.jsonrpc === "2.0" && typeof v.method === "string";
}

/** The JSON Schema a client sees for a tool's arguments. */
export function inputJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { target: "draft-7", io: "input" }) as Record<
    string,
    unknown
  >;
  delete json.$schema;
  return json;
}

function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message))
    .join("; ");
}

export interface McpServerOptions<Ctx> {
  info: ServerInfo;
  tools: ReadonlyArray<McpTool<Ctx, z.ZodType>>;
  /** Turns an unexpected error into a message, or null to hide it. */
  describeError?: (err: unknown) => string | null;
}

export function createMcpServer<Ctx>(opts: McpServerOptions<Ctx>) {
  const byName = new Map(opts.tools.map((t) => [t.name, t]));
  const toolList = opts.tools.map((t) => ({
    name: t.name,
    title: t.title,
    description: t.description,
    inputSchema: inputJsonSchema(t.input),
    annotations: { title: t.title, ...t.annotations },
  }));

  async function callTool(params: Record<string, unknown>, ctx: Ctx) {
    const name = params.name;
    const tool = typeof name === "string" ? byName.get(name) : undefined;
    if (!tool) return null;

    const parsed = tool.input.safeParse(params.arguments ?? {});
    if (!parsed.success) {
      return toolResult(`Invalid arguments: ${describeIssues(parsed.error)}`, true);
    }
    try {
      const output = await tool.run(parsed.data, ctx);
      return toolResult(
        typeof output === "string" ? output : JSON.stringify(output ?? null, null, 2),
      );
    } catch (err) {
      if (err instanceof ToolError) return toolResult(err.message, true);
      const message = opts.describeError?.(err);
      if (message) return toolResult(message, true);
      console.error(`[mcp] tool ${tool.name} failed:`, err);
      return toolResult("The tool failed unexpectedly. Try again, or check the server logs.", true);
    }
  }

  async function dispatch(message: JsonRpcRequest, ctx: Ctx): Promise<JsonRpcResponse | null> {
    const id = message.id ?? null;
    // Notifications (no id) get no response, whatever they are.
    const isNotification = message.id === undefined || message.id === null;

    switch (message.method) {
      case "initialize": {
        const requested = message.params?.protocolVersion;
        const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(
          requested as (typeof SUPPORTED_PROTOCOL_VERSIONS)[number],
        )
          ? (requested as string)
          : SUPPORTED_PROTOCOL_VERSIONS[0];
        return {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion,
            capabilities: { tools: { listChanged: false } },
            serverInfo: {
              name: opts.info.name,
              title: opts.info.title,
              version: opts.info.version,
            },
            instructions: opts.info.instructions,
          },
        };
      }
      case "ping":
        return isNotification ? null : { jsonrpc: "2.0", id, result: {} };
      case "tools/list":
        return { jsonrpc: "2.0", id, result: { tools: toolList } };
      case "tools/call": {
        const result = await callTool(message.params ?? {}, ctx);
        if (!result) return rpcError(id, INVALID_PARAMS, "Unknown tool");
        return { jsonrpc: "2.0", id, result };
      }
      default:
        if (isNotification) return null;
        return rpcError(id, METHOD_NOT_FOUND, `Method not found: ${message.method}`);
    }
  }

  async function handleOne(raw: unknown, ctx: Ctx): Promise<JsonRpcResponse | null> {
    if (!isRequest(raw)) {
      // A response or anything else a client sends us needs no reply.
      if (raw && typeof raw === "object" && ("result" in raw || "error" in raw)) return null;
      return rpcError(null, INVALID_REQUEST, "Invalid JSON-RPC message");
    }
    try {
      return await dispatch(raw, ctx);
    } catch (err) {
      console.error("[mcp] dispatch failed:", err);
      return rpcError(raw.id ?? null, INTERNAL_ERROR, "Internal error");
    }
  }

  /** Handles one HTTP POST to the MCP endpoint. */
  async function handlePost(request: Request, ctx: Ctx): Promise<Response> {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return new Response(JSON.stringify(rpcError(null, PARSE_ERROR, "Parse error")), {
        status: 400,
        headers: JSON_HEADERS,
      });
    }

    if (Array.isArray(body)) {
      const replies = (await Promise.all(body.map((m) => handleOne(m, ctx)))).filter(
        (r): r is JsonRpcResponse => r !== null,
      );
      if (!replies.length) return new Response(null, { status: 202 });
      return new Response(JSON.stringify(replies), { headers: JSON_HEADERS });
    }

    const reply = await handleOne(body, ctx);
    if (!reply) return new Response(null, { status: 202 });
    return new Response(JSON.stringify(reply), { headers: JSON_HEADERS });
  }

  return { handlePost, tools: toolList };
}

function toolResult(text: string, isError = false) {
  return { content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) };
}
