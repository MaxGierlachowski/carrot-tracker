/**
 * Route-side loaders: a record by id from the *active* tracker, or a 404.
 *
 * The collection rules admit every tracker the caller belongs to, so a by-id
 * fetch alone let a member of two trackers read and change the inactive one's
 * records. Each loader here resolves the request's tracker scope first and
 * looks the record up within it (see `db/scoped.ts`); a record of another
 * tracker answers exactly like a missing one, so ids stay unenumerable.
 */
import type { APIContext } from "astro";
import type PocketBase from "pocketbase";

import { recordId } from "@/shared/schemas";
import type { Id } from "@/shared/types";

import { requireTracker } from "./auth";
import { found, notFound, parse } from "./http";
import * as accounts from "./repositories/accounts";
import * as budgets from "./repositories/budgets";
import * as recurring from "./repositories/recurring";
import * as transactions from "./repositories/transactions";
import * as trips from "./repositories/trips";

type Ctx = Pick<APIContext, "params" | "locals" | "cookies">;

/** The validated `[id]` route parameter. */
export const routeId = (ctx: Pick<APIContext, "params">): Id => parse(recordId, ctx.params.id);

export async function loadTransaction(ctx: Ctx, opts: { owner?: boolean } = {}) {
  const scope = await requireTracker(ctx.locals, ctx.cookies, opts);
  const transaction = found(
    await transactions.getInTracker(ctx.locals.pb, scope.trackerId, routeId(ctx)),
    "Transaction not found",
  );
  return { ...scope, transaction };
}

export async function loadTrip(ctx: Ctx) {
  const scope = await requireTracker(ctx.locals, ctx.cookies);
  const trip = found(
    await trips.getInTracker(ctx.locals.pb, scope.trackerId, routeId(ctx), scope.user.id),
    "Trip not found",
  );
  return { ...scope, trip };
}

export async function loadBudget(ctx: Ctx) {
  const scope = await requireTracker(ctx.locals, ctx.cookies);
  const budget = found(
    await budgets.getInTracker(ctx.locals.pb, scope.trackerId, routeId(ctx)),
    "Budget not found",
  );
  return { ...scope, budget };
}

export async function loadAccount(ctx: Ctx, opts: { owner?: boolean } = {}) {
  const scope = await requireTracker(ctx.locals, ctx.cookies, opts);
  const account = found(
    await accounts.getInTracker(ctx.locals.pb, scope.trackerId, routeId(ctx)),
    "Account not found",
  );
  return { ...scope, account };
}

/** The series behind an occurrence, from the same tracker. */
export async function loadSeries(pb: PocketBase, trackerId: Id, id: Id) {
  return found(await recurring.getInTracker(pb, trackerId, id), "Recurring series not found");
}

/** Throws a 404 unless every id is a transaction of the tracker. */
export async function requireTransactionsInTracker(
  pb: PocketBase,
  trackerId: Id,
  ids: readonly Id[],
): Promise<void> {
  const owned = await transactions.idsInTracker(pb, trackerId, ids);
  if (ids.some((id) => !owned.has(id))) throw notFound("Transaction not found");
}
