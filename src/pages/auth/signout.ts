/**
 * Sign Out API Endpoint
 *
 * Handles user logout by clearing the Supabase session.
 * Uses server-side signout for security.
 */

import type { APIRoute } from "astro";

import { createSupabaseServerClient } from "@/lib/supabase";

export const POST: APIRoute = async ({ cookies, redirect }) => {
  const supabase = createSupabaseServerClient(cookies);

  // Sign out the user
  const { error } = await supabase.auth.signOut();

  if (error) {
    console.error("Sign out error:", error.message);
    // Still redirect to home even on error
  }

  // Clear any remaining auth cookies manually as a fallback
  const projectRef = import.meta.env.PUBLIC_SUPABASE_URL?.match(
    /https:\/\/(.+)\.supabase\.co/,
  )?.[1];

  if (projectRef) {
    cookies.delete(`sb-${projectRef}-auth-token`, { path: "/" });
  }
  cookies.delete("sb-access-token", { path: "/" });
  cookies.delete("sb-refresh-token", { path: "/" });

  // Redirect to login page
  return redirect("/");
};

// Also support GET for simple link-based logout
export const GET: APIRoute = async (context) => {
  return POST(context);
};
