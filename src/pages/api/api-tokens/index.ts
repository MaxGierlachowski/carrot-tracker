import { t } from "@/lib/i18n";
import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { badRequest, handle, json, readBody } from "@/server/http";
import * as apiTokens from "@/server/repositories/apiTokens";
import { createApiTokenBody } from "@/shared/schemas";

/** A user may hold this many tokens at once; enough for every client they use. */
const MAX_TOKENS = 20;

/** The signed-in user's own tokens, across all their trackers. */
export const GET = handle(async ({ locals }) => {
  const user = requireUser(locals);
  return json({ data: await apiTokens.listForUser(locals.pb, user.id) });
});

/**
 * Creates a token for the active tracker. The plaintext is in this response
 * and nowhere else, ever again.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { name } = await readBody(request, createApiTokenBody);
  const existing = await apiTokens.listForUser(locals.pb, user.id);
  if (existing.length >= MAX_TOKENS) {
    throw badRequest(
      t("You already have {count} tokens. Revoke one first.", { count: MAX_TOKENS }),
    );
  }

  const adminPb = await getAdminPb();
  const { token, plaintext } = await apiTokens.create(adminPb, {
    userId: user.id,
    trackerId,
    name,
  });
  return json({ data: { token, secret: plaintext } }, 201);
});
