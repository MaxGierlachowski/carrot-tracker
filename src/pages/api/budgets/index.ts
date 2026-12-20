import { requireTracker } from "@/server/auth";
import { handle, json, readBody } from "@/server/http";
import * as budgets from "@/server/repositories/budgets";
import { listSummaries } from "@/server/services/budgets";
import { createBudgetBody } from "@/shared/schemas";

/** Every budget in the active tracker with where it stands. */
export const GET = handle(async ({ locals, cookies }) => {
  const { trackerId } = await requireTracker(locals, cookies);
  return json({ data: await listSummaries(locals.pb, trackerId) });
});

export const POST = handle(async ({ request, locals, cookies }) => {
  const { user, trackerId } = await requireTracker(locals, cookies);
  const body = await readBody(request, createBudgetBody);
  return json({ data: await budgets.create(locals.pb, user.id, trackerId, body) }, 201);
});
