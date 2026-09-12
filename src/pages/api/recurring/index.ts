import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json, readBody } from "@/server/http";
import * as recurringRepo from "@/server/repositories/recurring";
import { createRecurringBody } from "@/shared/schemas";
import type { TransactionType } from "@/shared/types";

export const GET = handle(async ({ locals, cookies, url }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const typeParam = url.searchParams.get("type");
  const type =
    typeParam === "expense" || typeParam === "income" ? (typeParam as TransactionType) : undefined;

  return json({ data: await recurringRepo.listForTracker(locals.pb, trackerId, type) });
});

export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const body = await readBody(request, createRecurringBody);
  const template = await recurringRepo.create(locals.pb, {
    trackerId,
    userId: user.id,
    ...body,
    accountId: body.accountId ?? null,
    endDate: body.endDate ?? null,
  });
  return json({ data: template }, 201);
});
