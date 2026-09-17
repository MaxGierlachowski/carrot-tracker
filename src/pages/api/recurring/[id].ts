import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { badRequest, handle, json, notFound, readBody } from "@/server/http";
import * as recurringRepo from "@/server/repositories/recurring";
import * as transactionsRepo from "@/server/repositories/transactions";
import { deleteTemplate, updateSeries } from "@/server/services/recurring";
import { updateRecurringBody } from "@/shared/schemas";

/**
 * Loads the series and confirms it belongs to the *active* tracker.
 *
 * Looking it up by id alone was not enough: the collection rules scope reads to
 * every tracker the caller belongs to, so a user with two trackers could read,
 * edit and delete the inactive one's series by id. The lookup is scoped to the
 * tracker instead, and a miss is a 404 rather than a 403 so ids stay
 * unenumerable.
 */
async function load(locals: App.Locals, cookies: Parameters<typeof getTrackerId>[0], id?: string) {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);
  if (!id) throw badRequest("Series id is required");
  const template = (await recurringRepo.listForTracker(locals.pb, trackerId)).find(
    (t) => t.id === id,
  );
  if (!template) throw notFound("Recurring series not found");
  return { user, trackerId, template };
}

/** The series plus the occurrences it has produced so far. */
export const GET = handle(async ({ params, locals, cookies }) => {
  const { trackerId, template } = await load(locals, cookies, params.id);
  const occurrences = await transactionsRepo.listAll(
    locals.pb,
    { trackerId, recurringId: template.id },
    { expand: false },
  );
  return json({ data: { series: template, occurrences } });
});

/**
 * Edits the series and the occurrences it has already produced.
 *
 * `updateSeries` propagates the new values to those rows and, when the schedule
 * itself changed, prunes and re-materializes them -- writing the template alone
 * left the visible transactions showing the old figures.
 */
export const PUT = handle(async ({ params, request, locals, cookies }) => {
  const { user, trackerId, template } = await load(locals, cookies, params.id);
  const body = await readBody(request, updateRecurringBody);
  const result = await updateSeries(locals.pb, template, body, { trackerId, userId: user.id });
  return json({ data: result.template });
});

export const PATCH = PUT;

/**
 * Deletes the series. The transactions it already produced are kept and become
 * standalone rows unless `?deleteOccurrences=true` says otherwise.
 */
export const DELETE = handle(async ({ params, locals, cookies, url }) => {
  const { trackerId, template } = await load(locals, cookies, params.id);
  const deleteOccurrences = url.searchParams.get("deleteOccurrences") === "true";
  const { detached } = await deleteTemplate(locals.pb, template.id, trackerId, {
    deleteOccurrences,
  });
  return json({ success: true, detached });
});
