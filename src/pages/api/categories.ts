import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { isUniqueViolation } from "@/server/db/errors";
import { conflict, handle, json, readBody } from "@/server/http";
import * as categories from "@/server/repositories/categories";
import { createCategoryBody } from "@/shared/schemas";
import type { TransactionType } from "@/shared/types";

export const GET = handle(async ({ locals, cookies, url }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const typeParam = url.searchParams.get("type");
  const type =
    typeParam === "expense" || typeParam === "income" ? (typeParam as TransactionType) : undefined;

  // Every tracker is seeded with its starting categories on creation, so there
  // is no hardcoded fallback list.
  return json({ data: await categories.listForTracker(locals.pb, trackerId, type) });
});

export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const body = await readBody(request, createCategoryBody);
  try {
    return json({ data: await categories.create(locals.pb, trackerId, body) }, 201);
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict("That category already exists", "duplicate");
    throw err;
  }
});
