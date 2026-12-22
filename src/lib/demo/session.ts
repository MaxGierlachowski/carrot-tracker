/** Who is "signed in" while the demo runs. Small on purpose: the server imports it too. */
import type { AuthUser } from "@/shared/types";

/** On the web, holds the id of the running demo. Every start gets fresh sample data. */
export const DEMO_COOKIE = "demo";

export const DEMO_TRACKER_ID = "demotracker0001";

export const demoUser: AuthUser = {
  id: "demouser0000001",
  email: "demo@example.com",
  name: "Demo",
  verified: true,
};
