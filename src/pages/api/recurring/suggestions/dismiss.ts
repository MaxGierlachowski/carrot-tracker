import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json, readBody } from "@/server/http";
import { dismissSuggestion } from "@/server/services/recurringSuggestions";
import { dismissSuggestionBody } from "@/shared/schemas";

/**
 * Stops suggesting a payee at about this amount, for everyone in the tracker.
 * A small price change does not bring the suggestion back.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const body = await readBody(request, dismissSuggestionBody);
  await dismissSuggestion(locals.pb, { trackerId, userId: user.id }, body);
  return json({ success: true }, 201);
});
