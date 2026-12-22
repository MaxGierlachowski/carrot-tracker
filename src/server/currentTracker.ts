import type { AstroCookies } from "astro";

import { DEMO_TRACKER_ID } from "@/lib/demo/session";
import { t } from "@/lib/i18n";
import type { Id } from "@/shared/types";

import { type ServerLocals, TRACKER_COOKIE } from "./auth";
import * as trackers from "./repositories/trackers";

export interface CurrentTracker {
  id: Id;
  name: string;
  isOwner: boolean;
}

/** The tracker a page is about, or null when none is chosen or the user has left it. */
export async function currentTracker(
  { pb, user, demoId }: ServerLocals,
  cookies: AstroCookies,
): Promise<CurrentTracker | null> {
  if (demoId) return { id: DEMO_TRACKER_ID, name: t("My Tracker"), isOwner: true };
  const id = cookies.get(TRACKER_COOKIE)?.value;
  if (!id || !user) return null;
  const membership = await trackers.getMembership(pb, id, user.id);
  if (!membership) return null;
  const tracker = await trackers.getById(pb, id);
  return { id, name: tracker?.name ?? t("My Tracker"), isOwner: membership.role === "owner" };
}
