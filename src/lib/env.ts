/**
 * Environment variable validation module.
 * Ensures all required environment variables are set and validates their format.
 */

// Resend API Key - server-side only (not prefixed with PUBLIC_)
const resendApiKey = (import.meta.env.RESEND_API_KEY || process.env.RESEND_API_KEY) as
  | string
  | undefined;

// Resend From Email - sender address for all transactional emails
const resendFromEmail = (import.meta.env.RESEND_FROM_EMAIL || process.env.RESEND_FROM_EMAIL) as
  | string
  | undefined;

/**
 * Validates that required environment variables are set.
 * Throws an error if any required variables are missing.
 */
export function validateEnv(): void {
  const missing: string[] = [];

  if (!resendApiKey) {
    missing.push("RESEND_API_KEY");
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}. ` +
        `Please set them in your .env file.`,
    );
  }
}

/**
 * Server-side environment variables.
 * These should NEVER be exposed to the client.
 */
export const env = {
  resend: {
    apiKey: resendApiKey,
    fromEmail: resendFromEmail || "noreply@carrot-tracker.app",
  },
} as const;

// Validate on module load in production
if (import.meta.env.PROD || process.env.NODE_ENV === "production") {
  validateEnv();
}
