import { defineMiddleware } from "astro:middleware";

import { AUTH_COOKIE } from "@/server/auth";
import { createUserPb } from "@/server/db/pb";
import { startBankSyncScheduler } from "@/server/services/banking/scheduler";
import { clearAuthCookie, setAuthCookie, toAuthUser } from "@/server/session";

/** Everything under these prefixes requires a signed-in user. */
const PROTECTED = ["/dashboard", "/api"];

/**
 * API routes a signed-out visitor should be redirected to sign in for, rather
 * than answered with 401 JSON: they are reached by clicking a link in an email,
 * so the visitor is a person, not a script.
 */
const REDIRECT_INSTEAD_OF_401 = ["/api/invitations/confirm"];

/**
 * Reachable without a session cookie. Auth endpoints must work while signed
 * out; the MCP endpoint and the bank-sync trigger authenticate with their own
 * tokens. The bank callback hands app connections on to the app, which has no
 * browser session, and sends signed-out browsers to sign in itself.
 */
const PUBLIC_API = ["/api/auth/", "/api/mcp", "/api/bank/sync-all", "/api/bank/callback"];

// Module scope: runs once, when the server first loads the middleware.
startBankSyncScheduler();

export const onRequest = defineMiddleware(async (context, next) => {
  const { cookies, url, redirect, locals } = context;
  const pathname = url.pathname;

  const token = cookies.get(AUTH_COOKIE)?.value;
  const pb = createUserPb(token);

  if (token && pb.authStore.isValid) {
    try {
      // Verifies the token against the server and slides its expiry forward.
      // A locally valid JWT is not enough on its own: the account may have been
      // deleted or its password changed since the token was issued.
      const { token: refreshed, record } = await pb.collection("users").authRefresh();
      locals.user = toAuthUser(record);
      if (refreshed !== token) setAuthCookie(cookies, refreshed);
    } catch {
      pb.authStore.clear();
      clearAuthCookie(cookies);
      locals.user = null;
    }
  } else {
    if (token) clearAuthCookie(cookies);
    locals.user = null;
  }

  locals.pb = pb;

  const isPublicApi = PUBLIC_API.some((p) => pathname.startsWith(p));
  const isProtected =
    !isPublicApi && PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (isProtected && !locals.user) {
    if (
      pathname.startsWith("/api") &&
      !REDIRECT_INSTEAD_OF_401.some((p) => pathname.startsWith(p))
    ) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
    return redirect(`/?returnTo=${encodeURIComponent(pathname + url.search)}`);
  }

  return next();
});
