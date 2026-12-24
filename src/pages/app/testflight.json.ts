import type { APIRoute } from "astro";

import { json } from "@/server/http";
import { newestTestFlightBuild } from "@/server/services/testflight";

/** Public: the newest TestFlight build, `{}` while none is known. Read by app/src/lib/updates.ts. */
export const GET: APIRoute = async () => json((await newestTestFlightBuild()) ?? {});
