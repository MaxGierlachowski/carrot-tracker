import { requireTracker } from "@/server/auth";
import { handle, json, readBody } from "@/server/http";
import { loadSeries, routeId } from "@/server/loaders";
import { mergeSeries } from "@/server/services/recurring";
import { mergeRecurringBody } from "@/shared/schemas";

/**
 * Merges the series in the path into `targetId`: its bookings move over, the
 * placeholders that would count a payment twice go, and the series is deleted.
 */
export const POST = handle(async (ctx) => {
  const { trackerId } = await requireTracker(ctx.locals, ctx.cookies);
  const { targetId } = await readBody(ctx.request, mergeRecurringBody);
  const source = await loadSeries(ctx.locals.pb, trackerId, routeId(ctx));
  const keep = await loadSeries(ctx.locals.pb, trackerId, targetId);
  const { template, ...counts } = await mergeSeries(ctx.locals.pb, trackerId, keep, source);
  return json({ data: template, ...counts });
});
