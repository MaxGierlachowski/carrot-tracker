import type { APIRoute } from "astro";

import { DEMO_COOKIE } from "@/lib/demo/session";

/** Opens the app with sample data, without an account. Each visit starts afresh. */
export const GET: APIRoute = ({ cookies, locals, redirect }) => {
  if (!locals.user) {
    // Ends with the browser session, and holds nothing but a random id.
    cookies.set(DEMO_COOKIE, crypto.randomUUID(), { path: "/", httpOnly: true, sameSite: "lax" });
  }
  return redirect("/dashboard", 303);
};
