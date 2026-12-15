/**
 * The HTTP side of the MCP endpoint: token authentication, then the protocol.
 *
 * A personal access token identifies a user and the tracker it was created
 * in. It can arrive as a bearer header (Claude Code, Claude Desktop config,
 * any client that sends headers) or as the last path segment of the URL, for
 * clients such as claude.ai custom connectors that only take a URL.
 */
import { requireMembership } from "../auth";
import { isPbError } from "../db/errors";
import { getAdminPb, getPbAsUser } from "../db/pb";
import * as apiTokens from "../repositories/apiTokens";
import { bankTools } from "./bankTools";
import { createMcpServer } from "./protocol";
import { coreTools, type McpContext } from "./tools";

/** Writing `last_used` on every call would double the write load for nothing. */
const TOUCH_INTERVAL_MS = 10 * 60 * 1000;

const server = createMcpServer<McpContext>({
  info: {
    name: "carrot-tracker",
    title: "Carrot Tracker",
    version: "1.0.0",
    instructions:
      "Carrot Tracker is the user's personal finance tracker. Amounts are EUR and always " +
      "positive; `type` says whether money went out (expense) or came in (income). Dates are " +
      "YYYY-MM-DD. Look ids up with list_transactions or list_recurring before editing. " +
      "Transfers between the user's own accounts are left out of totals. Ask before deleting.",
  },
  tools: [...coreTools, ...bankTools],
  describeError(err) {
    // A rule denial or missing record is the user's data, not a server fault.
    if (isPbError(err) && (err.status === 404 || err.status === 403)) {
      return "That record does not exist or is not accessible with this token.";
    }
    if (isPbError(err) && err.status === 400) {
      return "PocketBase rejected the change. Check the values and try again.";
    }
    return null;
  },
});

function unauthorized(message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status: 401,
    headers: { "Content-Type": "application/json", "WWW-Authenticate": 'Bearer realm="mcp"' },
  });
}

export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  return match ? match[1]! : null;
}

async function resolveContext(token: string | null): Promise<McpContext | Response> {
  if (!token) return unauthorized("Missing access token");

  const adminPb = await getAdminPb();
  const resolved = await apiTokens.findByPlaintext(adminPb, token);
  if (!resolved) return unauthorized("Invalid or revoked access token");

  const pb = await getPbAsUser(resolved.userId);
  try {
    // The user may have left or been removed from the tracker since.
    await requireMembership(pb, resolved.trackerId, resolved.userId);
  } catch {
    return unauthorized("This token's user no longer has access to its tracker");
  }

  const last = resolved.lastUsed ? Date.parse(resolved.lastUsed) : 0;
  if (Date.now() - last > TOUCH_INTERVAL_MS) {
    apiTokens.touch(adminPb, resolved.id).catch(() => {});
  }

  return { pb, userId: resolved.userId, trackerId: resolved.trackerId };
}

export async function handleMcp(request: Request, token: string | null): Promise<Response> {
  if (request.method !== "POST") {
    // Stateless server: there is no event stream to open and no session to end.
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }
  const ctx = await resolveContext(token);
  if (ctx instanceof Response) return ctx;
  return server.handlePost(request, ctx);
}

export const mcpToolNames = server.tools.map((t) => t.name);
