/**
 * Server-side environment. Validated once at module load so a misconfigured
 * deployment fails at boot with a readable message rather than at the first
 * request with a stack trace.
 *
 * Never import this from a React component: it holds secrets.
 */
import { z } from "zod";

/**
 * Read from process.env at runtime, never from import.meta.env: since Astro 6
 * the latter is inlined at build time, which would bake whatever .env the build
 * machine had into the bundle and ignore what the host sets at runtime.
 *
 * An empty string counts as absent. Deployment UIs commonly pass a variable
 * that was left blank through as "", and treating that as a real value would
 * fail validation and crash the app at boot rather than falling back.
 */
function read(key: string): string | undefined {
  const value = process.env[key];
  return value && value.trim() ? value.trim() : undefined;
}

const schema = z.object({
  POCKETBASE_URL: z.url("POCKETBASE_URL must be a URL, e.g. http://pocketbase:8090"),
  POCKETBASE_ADMIN_EMAIL: z.email(),
  POCKETBASE_ADMIN_PASSWORD: z.string().min(8),
  /** Encrypts the API keys trackers store. Unset: derived from the admin password. */
  SETTINGS_ENCRYPTION_KEY: z.string().min(32).optional(),

  PUBLIC_SITE_URL: z.url().default("http://localhost:4321"),
  /** Shown on /privacy and /terms as the operator's contact. Optional. */
  CONTACT_EMAIL: z.email().optional(),

  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM_EMAIL: z.email().default("noreply@carrot-tracker.app"),

  LITELLM_BASE_URL: z.url().optional(),
  LITELLM_API_KEY: z.string().optional(),
  LITELLM_MODEL: z.string().optional(),

  // TypeSafe's Jev decision model. With a key set it categorizes instead of
  // LiteLLM, which then only answers the rows Jev could not.
  TYPESAFE_API_KEY: z.string().optional(),
  TYPESAFE_MODEL: z.string().default("jev-latest"),
  TYPESAFE_BASE_URL: z.url().default("https://api.typesafe.ai"),

  // Support chat through a self-hosted Chatwoot (an API inbox). Unset hides the chat.
  CHATWOOT_URL: z.url().optional(),
  CHATWOOT_INBOX_IDENTIFIER: z.string().optional(),
  CHATWOOT_HMAC_TOKEN: z.string().optional(),

  // Open banking through Enable Banking. Both unset disables bank sync.
  ENABLE_BANKING_APP_ID: z.uuid("ENABLE_BANKING_APP_ID must be the application id").optional(),
  /** The application's RSA private key: PEM, PEM with literal \n, or base64 of the PEM. */
  ENABLE_BANKING_PRIVATE_KEY: z.string().optional(),
  ENABLE_BANKING_API_URL: z.url().default("https://api.enablebanking.com"),
  /** Minutes between automatic syncs. Banks allow about four unattended reads a
   *  day per account under PSD2, hence six hours. 0 turns the scheduler off. */
  BANK_SYNC_INTERVAL_MINUTES: z.coerce.number().int().min(0).default(360),
  /** Bearer secret for POST /api/bank/sync-all, for an external cron instead. */
  BANK_SYNC_SECRET: z.string().min(24).optional(),
});

const KEYS = schema.keyof().options;

const parsed = schema.safeParse(Object.fromEntries(KEYS.map((k) => [k, read(k)])));

if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
  throw new Error(`Invalid server environment:\n${problems}\n\nSee .env.example.`);
}

export const env = parsed.data;

export type ServerEnv = typeof env;
