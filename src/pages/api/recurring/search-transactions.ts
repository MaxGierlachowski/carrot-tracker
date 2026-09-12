import { z } from "zod";

import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json, readBody } from "@/server/http";
import * as transactionsRepo from "@/server/repositories/transactions";
import { transactionType } from "@/shared/schemas";

const body = z.object({
  query: z.string().trim().max(200).optional(),
  type: transactionType.optional(),
  limit: z.number().int().min(1).max(100).default(50),
});

/** Free-text search used when attaching existing transactions to a series. */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { query, type, limit } = await readBody(request, body);
  const page = await transactionsRepo.list(
    locals.pb,
    { trackerId, type, search: query },
    { perPage: limit, expand: false },
  );
  return json({ data: page.items });
});
