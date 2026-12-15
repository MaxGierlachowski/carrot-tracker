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
 *
 * Before importing a schema that differs from the server's, it takes a
 * PocketBase backup named `pre-deploy-<timestamp>.zip` and keeps the newest
 * five of those (other backups are never touched). If the backup fails, the
 * sync stops with exit code 1 before changing anything, so a deploy never
 * migrates without a backup. PB_SYNC_BACKUP=false skips the backup on purpose.
 * See docs/POCKETBASE.md, "Backups before schema changes".
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import PocketBase, { type CollectionModel } from "pocketbase";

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

const schema = JSON.parse(readFileSync(schemaPath, "utf8")) as Record<string, unknown>[];

// ------------------------------------------------------------------ backup
const BACKUP_PREFIX = "pre-deploy-";
const BACKUPS_KEPT = 5;

/**
 * Whether `actual` already has everything `wanted` asks for. Objects may carry
 * extra keys (the server adds defaults and timestamps); arrays must match
 * element by element, since field order is part of the schema.
 */
function covers(actual: unknown, wanted: unknown): boolean {
  if (Array.isArray(wanted)) {
    return (
      Array.isArray(actual) &&
      actual.length === wanted.length &&
      wanted.every((w, i) => covers(actual[i], w))
    );
  }
  if (wanted && typeof wanted === "object") {
    if (!actual || typeof actual !== "object" || Array.isArray(actual)) return false;
    const a = actual as Record<string, unknown>;
    return Object.entries(wanted).every(([k, w]) => covers(a[k], w));
  }
  return actual === wanted;
}

/** The names of the collections whose server copy differs from schema.json. */
function changedCollections(server: Record<string, unknown>[]): string[] {
  const byId = new Map(server.map((c) => [c.id, c]));
  const byName = new Map(server.map((c) => [c.name, c]));
  return schema
    .filter((wanted) => {
      const { created: _c, updated: _u, fields, ...rest } = wanted;
      // Field ids can differ between instances for the same field (one
      // created by hand, one imported); names, types and options decide.
      const comparable = {
        ...rest,
        fields: (fields as Record<string, unknown>[]).map(({ id: _id, ...field }) => field),
      };
      const actual = byId.get(wanted.id) ?? byName.get(wanted.name);
      return !actual || !covers(actual, comparable);
    })
    .map((c) => String(c.name));
}

/** `pre-deploy-20261215t180312z.zip`: PocketBase allows only [a-z0-9_-] in a backup name. */
function backupName(now = new Date()): string {
  const stamp = now
    .toISOString()
    .replace(/\.\d+Z$/, "z")
    .replace(/[-:]/g, "")
    .toLowerCase();
  return `${BACKUP_PREFIX}${stamp}.zip`;
}

/** Deletes all but the newest `BACKUPS_KEPT` pre-deploy backups. Others are left alone. */
async function pruneBackups(): Promise<void> {
  const ours = (await pb.backups.getFullList())
    .filter((b) => b.key.startsWith(BACKUP_PREFIX) && b.key.endsWith(".zip"))
    .sort((a, b) => b.key.localeCompare(a.key));
  for (const old of ours.slice(BACKUPS_KEPT)) {
    await pb.backups.delete(old.key);
    console.log(`pb-sync: deleted old backup ${old.key}`);
  }
}

const server = (await pb.collections.getFullList()) as unknown as Record<string, unknown>[];
const changed = changedCollections(server);

if (changed.length === 0) {
  console.log("pb-sync: schema already up to date, no backup needed");
} else if (process.env.PB_SYNC_BACKUP === "false") {
  console.warn(`pb-sync: PB_SYNC_BACKUP=false, changing ${changed.join(", ")} WITHOUT a backup`);
} else {
  const name = backupName();
  console.log(`pb-sync: schema differs (${changed.join(", ")}); creating backup ${name}`);
  try {
    await pb.backups.create(name);
  } catch (err) {
    console.error(
      `pb-sync: backup ${name} failed, schema NOT changed:`,
      err instanceof Error ? err.message : err,
    );
    process.exit(1);
  }
  const listed = await pb.backups.getFullList();
  if (!listed.some((b) => b.key === name)) {
    console.error(`pb-sync: backup ${name} is not listed after creation, schema NOT changed`);
    process.exit(1);
  }
  console.log(`pb-sync: backup ${name} created`);
  // A failed cleanup must not block the deploy: the new backup exists.
  await pruneBackups().catch((err) =>
    console.warn("pb-sync: could not prune old backups:", err instanceof Error ? err.message : err),
  );
}

// ------------------------------------------------------------------ import
const beforeNames = new Set(server.map((c) => c.name));

await pb.collections.import(schema as unknown as CollectionModel[], false);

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
