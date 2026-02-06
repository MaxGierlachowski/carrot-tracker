import { createBrowserClient, createServerClient, parseCookieHeader } from '@supabase/ssr';
import type { AstroCookies } from 'astro';
import type { Database } from './database.types';

// Environment variables (PUBLIC_ prefix makes them available to client code in Astro)
const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase environment variables. Please set PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_ANON_KEY in your .env file.'
  );
}

/**
 * Creates a typed Supabase client for use in the browser (React components).
 * Uses cookie storage for session persistence.
 */
export function createSupabaseBrowserClient() {
  return createBrowserClient<Database>(supabaseUrl, supabaseAnonKey);
}

/**
 * Creates a typed Supabase client for use in Astro server-side code
 * (pages, middleware, API routes).
 * Uses parseCookieHeader for reliable cookie extraction and Astro's
 * cookie API for setting cookies securely.
 */
export function createSupabaseServerClient(
  cookies: AstroCookies,
  request?: Request
) {
  return createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        // Use parseCookieHeader for reliable cookie parsing from the request
        if (request) {
          return parseCookieHeader(request.headers.get('Cookie') ?? '');
        }

        // Fallback: manually collect known Supabase cookies
        const allCookies: { name: string; value: string }[] = [];

        const projectRef = supabaseUrl.match(/https:\/\/(.+)\.supabase\.co/)?.[1];
        if (projectRef) {
          const authTokenCookie = cookies.get(`sb-${projectRef}-auth-token`)?.value;
          if (authTokenCookie) {
            allCookies.push({ name: `sb-${projectRef}-auth-token`, value: authTokenCookie });
          }
        }

        return allCookies;
      },
      setAll(cookiesToSet) {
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
export type { User } from '@supabase/supabase-js';
export type { Database } from './database.types';
export type { Tables, TablesInsert, TablesUpdate } from './database.types';
