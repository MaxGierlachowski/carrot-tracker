/// <reference types="astro/client" />

type SupabaseClient = import("@supabase/supabase-js").SupabaseClient<
  import("@/lib/database.types").Database
>;
type User = import("@supabase/supabase-js").User;

declare namespace App {
  interface Locals {
    user: User | null;
    supabase: SupabaseClient;
  }
}

interface ImportMetaEnv {
  readonly PUBLIC_SUPABASE_URL: string;
  readonly PUBLIC_SUPABASE_ANON_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
