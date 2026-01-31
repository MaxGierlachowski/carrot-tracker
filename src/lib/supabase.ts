import { createBrowserClient, createServerClient, type CookieOptions } from '@supabase/ssr';
import type { AstroCookies } from 'astro';

// Environment variables (PUBLIC_ prefix makes them available to client code in Astro)
const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase environment variables. Please set PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_ANON_KEY in your .env file.'
  );
}

/**
 * Creates a Supabase client for use in the browser (React components).
 * Uses cookie storage for session persistence.
 */
export function createSupabaseBrowserClient() {
  return createBrowserClient(supabaseUrl, supabaseAnonKey);
}

/**
 * Creates a Supabase client for use in Astro server-side code (pages, middleware, API routes).
 * Handles cookie management securely through Astro's cookie API.
 */
export function createSupabaseServerClient(cookies: AstroCookies) {
  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        // Get all cookies and return them in the expected format
        const allCookies: { name: string; value: string }[] = [];
        
        // Astro's cookies.getAll() returns parsed cookies
        // We need to iterate and get the values
        const cookieHeader = cookies.get('sb-access-token')?.value;
        const refreshToken = cookies.get('sb-refresh-token')?.value;
        
        // Return Supabase auth cookies
        if (cookieHeader) {
          allCookies.push({ name: 'sb-access-token', value: cookieHeader });
        }
        if (refreshToken) {
          allCookies.push({ name: 'sb-refresh-token', value: refreshToken });
        }
        
        // Also check for the combined auth token cookie pattern
        // Supabase uses a cookie named `sb-<project-ref>-auth-token`
        const projectRef = supabaseUrl.match(/https:\/\/(.+)\.supabase\.co/)?.[1];
        if (projectRef) {
          const authTokenCookie = cookies.get(`sb-${projectRef}-auth-token`)?.value;
          if (authTokenCookie) {
            allCookies.push({ name: `sb-${projectRef}-auth-token`, value: authTokenCookie });
          }
        }
        
        return allCookies;
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookies.set(name, value, {
            path: options.path ?? '/',
            httpOnly: true,
            secure: import.meta.env.PROD,
            sameSite: 'lax',
            maxAge: options.maxAge,
          });
        });
      },
    },
  });
}

// Re-export types for convenience
export type { Session, User } from '@supabase/supabase-js';
