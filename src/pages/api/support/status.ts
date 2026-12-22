import { requireUser } from "@/server/auth";
import { handle, json } from "@/server/http";
import { isSupportConfigured } from "@/server/services/support";

/** Lets the app hide the chat on servers without Chatwoot. */
export const GET = handle(async ({ locals }) => {
  requireUser(locals);
  return json({ enabled: isSupportConfigured });
});
