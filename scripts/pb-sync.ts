/**
 * Applies `pocketbase/schema.json` and the instance settings to a PocketBase
 * server, as a superuser. Idempotent: safe to run on every boot.
 *
 *   npm run pb:sync
 *
 * In production this runs from the container entrypoint when PB_SYNC_ON_BOOT is
 * "true", so a Dokploy deploy brings the instance to the schema of the deployed
 * commit. Set PB_SYNC_ON_BOOT=false for any environment that must not be
 * touched (for example a preview branch pointed at shared data).
 *
 * The import is additive (`deleteMissing: false`): it never drops a collection
 * or a field, so it cannot destroy data on its own. Destructive changes are
 * done by hand in the dashboard and then re-exported with pb-build-schema.mjs.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import PocketBase from "pocketbase";

const here = dirname(fileURLToPath(import.meta.url));
const schemaPath = join(here, "..", "pocketbase", "schema.json");

/** docker compose passes an unset variable through as "", so `??` is not
 *  enough: an empty string must fall back too. */
function envOr(key: string, fallback: string): string {
  const v = process.env[key];
  return v && v.trim() ? v.trim() : fallback;
}

const url = process.env.POCKETBASE_URL;
const email = process.env.POCKETBASE_ADMIN_EMAIL;
const password = process.env.POCKETBASE_ADMIN_PASSWORD;

if (!url || !email || !password) {
  console.error(
    "pb-sync: POCKETBASE_URL, POCKETBASE_ADMIN_EMAIL and POCKETBASE_ADMIN_PASSWORD are required.",
  );
  process.exit(1);
}

/** PocketBase may still be starting when the app container comes up. */
async function waitForHealth(baseUrl: string, attempts = 30): Promise<void> {
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    if (i === attempts) throw new Error(`PocketBase at ${baseUrl} did not become healthy`);
    await new Promise((r) => setTimeout(r, 2000));
  }
}

const pb = new PocketBase(url);
pb.autoCancellation(false);

await waitForHealth(url);
await pb.collection("_superusers").authWithPassword(email, password);

const schema = JSON.parse(readFileSync(schemaPath, "utf8"));

const before = await pb.collections.getFullList({ fields: "name" });
const beforeNames = new Set(before.map((c) => c.name));

await pb.collections.import(schema, false);

const after = await pb.collections.getFullList({ fields: "name" });
const added = after.map((c) => c.name).filter((n) => !beforeNames.has(n));

console.log(
  added.length
    ? `pb-sync: imported ${schema.length} collections (new: ${added.join(", ")})`
    : `pb-sync: imported ${schema.length} collections (no new collections)`,
);

// ---------------------------------------------------------------- settings
const siteUrl = envOr("PUBLIC_SITE_URL", "http://localhost:4321");

const settings: Record<string, unknown> = {
  meta: {
    appName: "Carrot Tracker",
    // {APP_URL} in the verification email template resolves to this.
    appURL: siteUrl,
    senderName: "Carrot Tracker",
    senderAddress: envOr("RESEND_FROM_EMAIL", "noreply@carrot-tracker.app"),
  },
  batch: {
    enabled: true,
    // Materializing a daily recurring template over a year is ~365 rows.
    maxRequests: 500,
    timeout: 10,
    maxBodySize: 0,
  },
  rateLimits: {
    // Every request arrives from the single app-container IP, so PocketBase's
    // per-IP limiter would throttle the whole app. Limits stay in the app.
    enabled: false,
  },
};

// Only touch SMTP when explicitly asked, so an instance already configured by
// hand (as on the shared Dokploy PocketBase) is not overwritten.
if (process.env.PB_SYNC_SMTP === "true") {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error("pb-sync: PB_SYNC_SMTP=true but RESEND_API_KEY is unset.");
    process.exit(1);
  }
  settings.smtp = {
    enabled: true,
    host: "smtp.resend.com",
    port: 465,
    tls: true,
    username: "resend",
    password: key,
  };
}

await pb.settings.update(settings);
console.log(
  `pb-sync: settings applied (appURL=${siteUrl}, batch=on, rateLimits=off` +
    `${process.env.PB_SYNC_SMTP === "true" ? ", smtp=resend" : ""})`,
);
