import { secretMatches } from "@mxgi/app-kit/server";

import { handle, json, notFound, readBody } from "@/server/http";
import { notifyReply, webhookSecret } from "@/server/services/support";
import { supportWebhookBody } from "@/shared/schemas";

/** Chatwoot's account webhook. The secret in the path is its only authentication. */
export const POST = handle(async ({ params, request }) => {
  if (!secretMatches(params.secret, webhookSecret())) throw notFound();
  await notifyReply(await readBody(request, supportWebhookBody));
  return json({ ok: true });
});
