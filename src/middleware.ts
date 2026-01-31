import { defineMiddleware } from "astro:middleware";
import { createSupabaseServerClient } from "@/lib/supabase";

// Routes that require authentication
const protectedRoutes = ["/dashboard"];

// Routes that should redirect to dashboard if already authenticated
const authRoutes = ["/"];

export const onRequest = defineMiddleware(async (context, next) => {
  const { cookies, url, redirect, locals } = context;
  const pathname = url.pathname;

  // Create a server-side Supabase client
  const supabase = createSupabaseServerClient(cookies);

  // Get the current session
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error) {
    console.error("Session error:", error.message);
  }

  // Store session and supabase client in locals for use in pages
  locals.session = session;
  locals.supabase = supabase;

  // Check if the current route is protected
  const isProtectedRoute = protectedRoutes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  // Check if the current route is an auth route (login/signup)
  const isAuthRoute = authRoutes.includes(pathname);

  // Redirect unauthenticated users away from protected routes
  if (isProtectedRoute && !session) {
    return redirect("/");
  }

  // Optionally redirect authenticated users away from auth routes
  // Uncomment the following if you want to auto-redirect logged-in users from the login page
  // if (isAuthRoute && session) {
  //   return redirect("/dashboard");
  // }

  return next();
});
