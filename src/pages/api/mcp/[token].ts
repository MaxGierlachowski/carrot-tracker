import type { APIRoute } from "astro";

import { bearerToken, handleMcp } from "@/server/mcp/endpoint";

/**
 * The same endpoint with the token in the path, for clients that only accept a
 * URL (claude.ai custom connectors). Treat the full URL as the secret.
 */
export const ALL: APIRoute = ({ request, params }) =>
  handleMcp(request, bearerToken(request) ?? params.token ?? null);
