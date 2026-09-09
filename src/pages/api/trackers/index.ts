import { getTrackerId, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json } from "@/server/http";
import * as trackers from "@/server/repositories/trackers";
import { setTrackerCookie } from "@/server/session";

export const GET = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const list = await trackers.listForUser(locals.pb, user.id);

  // Keep the active-tracker cookie pointing at something the user still belongs
  // to: they may have been removed from the one it names.
  let currentTrackerId: string | null = null;
  try {
    currentTrackerId = getTrackerId(cookies);
  } catch {
    currentTrackerId = null;
  }
  if (!currentTrackerId || !list.some((t) => t.id === currentTrackerId)) {
    currentTrackerId = list[0]?.id ?? null;
    if (currentTrackerId) setTrackerCookie(cookies, currentTrackerId);
  }

  return json({ data: list, currentTrackerId });
});

export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const { createTrackerBody } = await import("@/shared/schemas");
  const { readBody } = await import("@/server/http");
  const { name } = await readBody(request, createTrackerBody);

  // Creating a tracker also creates the owner membership and the starting
  // categories, which the collection rules forbid to a user directly.
  const adminPb = await getAdminPb();
  const tracker = await trackers.createWithOwner(adminPb, user.id, name);
  setTrackerCookie(cookies, tracker.id);
  return json({ data: tracker }, 201);
});
