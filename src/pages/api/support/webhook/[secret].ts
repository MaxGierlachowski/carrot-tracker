import { timingSafeEqual } from "node:crypto";

import { handle, json, notFound, readBody } from "@/server/http";
import { isSupportConfigured, notifyReply, webhookSecret } from "@/server/services/support";
import { supportWebhookBody } from "@/shared/schemas";

function matches(given: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(webhookSecret());
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Chatwoot's account webhook. The secret in the path is its only authentication. */
export const POST = handle(async ({ params, request }) => {
  if (!isSupportConfigured || !matches(params.secret ?? "")) throw notFound();
  await notifyReply(await readBody(request, supportWebhookBody));
  return json({ ok: true });
});
