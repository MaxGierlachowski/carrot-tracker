import { defineMiddleware } from "astro:middleware";

import { createSupabaseServerClient } from "@/lib/supabase";

// Routes that require authentication
const protectedRoutes = ["/dashboard", "/api"];

// API routes that should redirect to login instead of returning JSON when unauthenticated
const redirectApiRoutes = ["/api/invitations/confirm", "/api/invitations/"];

export const onRequest = defineMiddleware(async (context, next) => {
  const { cookies, url, redirect, locals, request } = context;
  const pathname = url.pathname;

  // Create a server-side Supabase client (passing request for reliable cookie parsing)
  const supabase = createSupabaseServerClient(cookies, request);

  // Store supabase client in locals for use in pages and API routes
  locals.supabase = supabase;

  // Use getUser() instead of getSession() — getUser() contacts the Supabase Auth
  // server to verify the JWT, whereas getSession() reads unverified data from cookies.
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) {
    // Don't log "Auth session missing" — that's normal for unauthenticated visitors
    if (error.message !== "Auth session missing!") {
      console.error("Auth error:", error.message);
    }
  }

  // Store the verified user in locals
  locals.user = user;

  // Check if the current route is protected
  const isProtectedRoute = protectedRoutes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );

  // Redirect unauthenticated users away from protected routes
  if (isProtectedRoute && !user) {
    // For API routes, return 401 JSON response instead of redirect
    // (except for specific routes that should redirect to login)
    if (
      pathname.startsWith("/api") &&
      !redirectApiRoutes.some((route) => pathname.startsWith(route))
    ) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
    return redirect("/");
  }

  return next();
});
