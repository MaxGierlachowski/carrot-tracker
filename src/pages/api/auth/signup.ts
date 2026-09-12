import type { APIRoute } from "astro";

import { isUniqueViolation } from "@/server/db/errors";
import { createUserPb } from "@/server/db/pb";
import { handle, json, readBody } from "@/server/http";
import { signupBody } from "@/shared/schemas";

/** Naive per-IP throttle so the endpoint cannot be used to blast verification
 *  email at an address. Per process, which is enough for a single container. */
const attempts = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || now > entry.resetAt) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_PER_WINDOW;
}

export const POST: APIRoute = handle(async ({ request, clientAddress }) => {
  const { email, password, passwordConfirm } = await readBody(request, signupBody);

  const message =
    "Check your email. If an account can be created for that address, a verification link is on its way.";

  if (rateLimited(clientAddress ?? "unknown")) {
    // Same body as success: a rate-limited attacker learns nothing either.
    return json({ message });
  }

  const pb = createUserPb();
  try {
    await pb.collection("users").create({ email, password, passwordConfirm });
    await pb.collection("users").requestVerification(email);
  } catch (err) {
    // An address that already exists must produce the same answer as a new one,
    // otherwise this endpoint enumerates accounts.
    if (!isUniqueViolation(err, "email")) throw err;
  }

  return json({ message });
});
