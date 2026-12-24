/**
 * The newest TestFlight build, for the update check of the iPhone app
 * (docs/app-updates.md). The iOS workflow writes it to a branch of the public
 * repository; it is passed on from here so the app only talks to this server.
 */
import { z } from "zod";

const SOURCE =
  "https://raw.githubusercontent.com/MaxGierlachowski/carrot-tracker/app-updates/testflight.json";
const KEEP_MS = 5 * 60_000;

const buildSchema = z.object({
  version: z.string().regex(/^\d+(\.\d+)*$/),
  build: z.string().regex(/^\d+(\.\d+)*$/),
});
export type TestFlightBuild = z.infer<typeof buildSchema>;

let known: TestFlightBuild | null = null;
let askedAt = 0;

/** Null before the first announced build. GitHub is asked every five minutes at most. */
export async function newestTestFlightBuild(now = Date.now()): Promise<TestFlightBuild | null> {
  if (now - askedAt < KEEP_MS) return known;
  askedAt = now;
  try {
    const response = await fetch(SOURCE, { signal: AbortSignal.timeout(5000) });
    if (response.ok) known = buildSchema.parse(await response.json());
  } catch (error) {
    // The last known build stays valid.
    console.error("TestFlight build:", error);
  }
  return known;
}
