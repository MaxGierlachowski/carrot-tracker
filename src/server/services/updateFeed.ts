/**
 * The newest TestFlight build, for the update check of the iPhone app
 * (docs/app-updates.md). The iOS workflow writes it to a branch of the public
 * repository; it is passed on from here so the app only talks to this server.
 */
import { z } from "zod";

const SOURCE =
  "https://raw.githubusercontent.com/MaxGierlachowski/carrot-tracker/app-updates/updates.json";
const KEEP_MS = 5 * 60_000;

const versionSchema = z.string().regex(/^\d+(\.\d+)*$/);
/** As the action update-feed of app-kit writes it. Everything else in the file is dropped. */
const feedSchema = z.object({
  id: z.literal("io.mxgi.carrottracker"),
  appId: z.string().regex(/^\d+$/),
  testflight: z.object({
    ios: z
      .object({
        version: versionSchema,
        build: versionSchema,
        minOs: versionSchema.optional(),
        expires: z.iso.datetime({ offset: true }).optional(),
      })
      .optional(),
  }),
});
export type UpdateFeed = z.infer<typeof feedSchema>;

let known: UpdateFeed | null = null;
let askedAt = 0;

/** Null before the first announced build. GitHub is asked every five minutes at most. */
export async function updateFeed(now = Date.now()): Promise<UpdateFeed | null> {
  if (now - askedAt < KEEP_MS) return known;
  askedAt = now;
  try {
    const response = await fetch(SOURCE, { signal: AbortSignal.timeout(5000) });
    if (response.ok) known = feedSchema.parse(await response.json());
  } catch (error) {
    // The last known build stays valid.
    console.error("Update feed:", error);
  }
  return known;
}
