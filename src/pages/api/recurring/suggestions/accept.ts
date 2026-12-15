import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json, notFound, readBody } from "@/server/http";
import { acceptSuggestion } from "@/server/services/recurringSuggestions";
import { acceptSuggestionBody } from "@/shared/schemas";

/**
 * Creates the series a suggestion describes and attaches the rows it was found
 * in. The suggestion is recomputed server-side, so only rows of this tracker
 * can be attached; 404 when it no longer exists.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { id, ...overrides } = await readBody(request, acceptSuggestionBody);
  const result = await acceptSuggestion(locals.pb, { trackerId, userId: user.id }, id, overrides);
  if (!result) throw notFound("That suggestion is no longer available");
  return json({ data: result.template, attached: result.attached }, 201);
});
