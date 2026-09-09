import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { badRequest, handle, json, notFound, readBody } from "@/server/http";
import * as recurringRepo from "@/server/repositories/recurring";
import * as transactionsRepo from "@/server/repositories/transactions";
import { updateRecurringBody } from "@/shared/schemas";

async function load(locals: App.Locals, cookies: Parameters<typeof getTrackerId>[0], id?: string) {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);
  if (!id) throw badRequest("Series id is required");
  const template = await recurringRepo.getById(locals.pb, id);
  if (!template) throw notFound("Recurring series not found");
  return { trackerId, template };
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

/** Edits the template. Occurrences already materialized keep their values
 *  unless the caller also updates them through the transaction endpoint. */
export const PUT = handle(async ({ params, request, locals, cookies }) => {
  const { template } = await load(locals, cookies, params.id);
  const body = await readBody(request, updateRecurringBody);
  return json({ data: await recurringRepo.update(locals.pb, template.id, body) });
});

export const PATCH = PUT;

/** Deleting the series cascades to every occurrence it generated. */
export const DELETE = handle(async ({ params, locals, cookies }) => {
  const { template } = await load(locals, cookies, params.id);
  await recurringRepo.remove(locals.pb, template.id);
  return json({ success: true });
});
