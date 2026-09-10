/**
 * Server-side environment. Validated once at module load so a misconfigured
 * deployment fails at boot with a readable message rather than at the first
 * request with a stack trace.
 *
 * Never import this from a React component: it holds secrets.
 */
import { z } from "zod";

/**
 * Astro exposes build-time values on import.meta.env and runtime values on
 * process.env; under the Node adapter the latter is what the host sets.
 *
 * An empty string counts as absent. Deployment UIs commonly pass a variable
 * that was left blank through as "", and treating that as a real value would
 * fail validation and crash the app at boot rather than falling back.
 */
function read(key: string): string | undefined {
  const fromMeta = (import.meta.env as Record<string, string | undefined>)[key];
  const value = fromMeta ?? process.env[key];
  return value && value.trim() ? value.trim() : undefined;
}

const schema = z.object({
  POCKETBASE_URL: z.string().url("POCKETBASE_URL must be a URL, e.g. http://pocketbase:8090"),
  POCKETBASE_ADMIN_EMAIL: z.string().email(),
  POCKETBASE_ADMIN_PASSWORD: z.string().min(8),

  PUBLIC_SITE_URL: z.string().url().default("http://localhost:4321"),

  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM_EMAIL: z.string().email().default("noreply@carrot-tracker.app"),

  LITELLM_BASE_URL: z.string().url().optional(),
  LITELLM_API_KEY: z.string().optional(),
  LITELLM_MODEL: z.string().optional(),
});

const KEYS = schema.keyof().options;

const parsed = schema.safeParse(Object.fromEntries(KEYS.map((k) => [k, read(k)])));

if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
  throw new Error(`Invalid server environment:\n${problems}\n\nSee .env.example.`);
}

export const env = parsed.data;

export type ServerEnv = typeof env;
