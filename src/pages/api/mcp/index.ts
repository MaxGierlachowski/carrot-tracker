import type { APIRoute } from "astro";

import { bearerToken, handleMcp } from "@/server/mcp/endpoint";

/** MCP endpoint, authenticated by `Authorization: Bearer ct_...`. */
export const ALL: APIRoute = ({ request }) => handleMcp(request, bearerToken(request));
