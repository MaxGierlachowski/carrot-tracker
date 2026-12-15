import { timingSafeEqual } from "node:crypto";

import type { APIRoute } from "astro";

import { env } from "@/server/env";
import { fail, json } from "@/server/http";
import { syncDueConnections } from "@/server/services/banking/sync";

function matches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Syncs every connection that is due, for an external scheduler (a Dokploy
 * schedule, cron, a Windmill job) as an alternative to the built-in one.
 * Authenticated by BANK_SYNC_SECRET, not a user session.
 *
 *   curl -X POST -H "Authorization: Bearer $BANK_SYNC_SECRET" .../api/bank/sync-all
 */
export const POST: APIRoute = async ({ request, url }) => {
  if (!env.BANK_SYNC_SECRET) return fail(404, "Not found");
  const given = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
  if (!matches(given, env.BANK_SYNC_SECRET)) return fail(401, "Unauthorized");

  // `?force=true` ignores the minimum age, e.g. for a manual backfill.
  const minAgeMs =
    url.searchParams.get("force") === "true" ? 0 : env.BANK_SYNC_INTERVAL_MINUTES * 60_000 * 0.9;
  try {
    return json({ data: await syncDueConnections(minAgeMs) });
  } catch (err) {
    console.error("[bank-sync] sync-all failed:", err);
    return fail(500, "Something went wrong");
  }
};
