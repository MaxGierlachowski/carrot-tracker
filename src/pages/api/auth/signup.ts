import { Limiter } from "@mxgi/app-kit/server";
import type { APIRoute } from "astro";

import { t } from "@/lib/i18n";
import { isUniqueViolation } from "@/server/db/errors";
import { createUserPb } from "@/server/db/pb";
import { handle, json, readBody } from "@/server/http";
import { signupBody } from "@/shared/schemas";

/** Naive per-IP throttle so the endpoint cannot be used to blast verification
 *  email at an address. Per process, which is enough for a single container. */
const attempts = new Limiter(5, 60 * 60 * 1000);

export const POST: APIRoute = handle(async ({ request, clientAddress }) => {
  const { email, password, passwordConfirm } = await readBody(request, signupBody);

  const message = t(
    "Check your email. If an account can be created for that address, a verification link is on its way.",
  );

  const address = clientAddress ?? "unknown";
  if (attempts.retryAfter(address)) {
    // Same body as success: a rate-limited attacker learns nothing either.
    return json({ message });
  }
  attempts.hit(address);

  const pb = createUserPb();
  try {
    await pb.collection("users").create({ email, password, passwordConfirm });
  } catch (err) {
    // An address that already exists must produce the same answer as a new one,
    // otherwise this endpoint enumerates accounts.
    if (!isUniqueViolation(err, "email")) throw err;
  }

  // Sent whether the account was just created or already existed. Someone whose
  // first verification mail never arrived would otherwise be stuck forever:
  // signing up again would hit the duplicate-email path and send nothing, with
  // the same reassuring message either way.
  try {
    await pb.collection("users").requestVerification(email);
  } catch (err) {
    // Never surface this. Whether the address exists is exactly what the
    // identical response above is hiding.
    console.error("[signup] could not request verification:", err);
  }

  return json({ message });
});
