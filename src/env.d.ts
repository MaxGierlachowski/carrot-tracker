/// <reference types="astro/client" />

declare namespace App {
  // Provided by src/middleware.ts on every request. Matches ServerLocals in
  // src/server/auth.ts, which the server layer is written against.
  interface Locals {
    /** PocketBase client acting as the signed-in user, or anonymous. */
    pb: import("pocketbase").default;
    user: import("@/shared/types").AuthUser | null;
    /** Set while a signed-out visitor looks around the demo. */
    demoId?: string;
  }
}

interface ImportMetaEnv {
  readonly POCKETBASE_URL: string;
  readonly POCKETBASE_ADMIN_EMAIL: string;
  readonly POCKETBASE_ADMIN_PASSWORD: string;
  readonly PUBLIC_SITE_URL: string;
  readonly RESEND_API_KEY?: string;
  readonly RESEND_FROM_EMAIL?: string;
  readonly LITELLM_BASE_URL?: string;
  readonly LITELLM_API_KEY?: string;
  readonly LITELLM_MODEL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
