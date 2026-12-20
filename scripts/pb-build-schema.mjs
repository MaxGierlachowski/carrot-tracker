/**
 * Authors the PocketBase schema against a running instance, then exports it to
 * `pocketbase/schema.json`.
 *
 * This is the *authoring* tool, run by hand against a scratch instance when the
 * schema changes. `scripts/pb-sync.ts` is the *applying* tool that ships in the
 * image and runs on deploy. Keeping them separate means production never
 * executes collection-construction logic, only a vetted JSON import.
 *
 *   node scripts/pb-build-schema.mjs
 */
import { writeFileSync } from "node:fs";

import PocketBase from "pocketbase";

const URL = process.env.POCKETBASE_URL ?? "http://127.0.0.1:8090";
const EMAIL = process.env.POCKETBASE_ADMIN_EMAIL;
const PASSWORD = process.env.POCKETBASE_ADMIN_PASSWORD;

const pb = new PocketBase(URL);
pb.autoCancellation(false);
await pb.collection("_superusers").authWithPassword(EMAIL, PASSWORD);

const id = {};

/** Membership predicates. `field` is the path to the tracker relation. */
const MEMBER = (field) =>
  `@collection.tracker_memberships:m.tracker ?= ${field} && @collection.tracker_memberships:m.user ?= @request.auth.id`;
const OWNER = (field) =>
  `@collection.tracker_memberships:o.tracker ?= ${field} && @collection.tracker_memberships:o.user ?= @request.auth.id && @collection.tracker_memberships:o.role ?= "owner"`;

const AUTH = '@request.auth.id != ""';
const body = (f) => `@request.body.${f}`;

const autodates = [
  { name: "created", type: "autodate", onCreate: true, onUpdate: false },
  { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
];

/** ISO date-only string. PocketBase `date` is a UTC datetime, which forces
 *  slicing everywhere and invites off-by-one bugs; the app works in local
 *  YYYY-MM-DD throughout and these sort/compare correctly in SQLite. */
const dateOnly = (name, required = false) => ({
  name,
  type: "text",
  required,
  pattern: "^\\d{4}-\\d{2}-\\d{2}$",
  max: 10,
});

/** maxSelect 1 is a single relation. Anything >1 makes it multi-valued, with
 *  array semantics and the `field+` / `field-` modifiers; 0 is NOT "unlimited",
 *  it collapses back to a single relation, so multi uses an explicit ceiling. */
const MANY = 999;

const rel = (name, target, opts = {}) => ({
  name,
  type: "relation",
  required: opts.required ?? false,
  collectionId: id[target],
  cascadeDelete: opts.cascade ?? false,
  minSelect: 0,
  maxSelect: opts.many ? MANY : 1,
});

const RULE_KEYS = ["listRule", "viewRule", "createRule", "updateRule", "deleteRule"];

/** Deferred rule assignments, applied in a second pass. Rules reference other
 *  collections (`@collection.tracker_memberships`), and `trackers` is created
 *  before `tracker_memberships` exists, so they cannot be set on create. */
const pendingRules = [];

async function upsert(spec) {
  const rules = {};
  for (const k of RULE_KEYS) {
    if (k in spec) {
      rules[k] = spec[k];
      delete spec[k];
    }
  }
  let existing = null;
  try {
    existing = await pb.collections.getOne(spec.name);
  } catch {
    // not created yet
  }
  const saved = existing
    ? await pb.collections.update(existing.id, spec)
    : await pb.collections.create(spec);
  id[spec.name] = saved.id;
  pendingRules.push([saved.id, spec.name, rules]);
  console.log(`  ${existing ? "updated" : "created"} ${spec.name}`);
  return saved;
}

// ---------------------------------------------------------------- users
const users = await pb.collections.getOne("users");
id.users = users.id;
await pb.collections.update(users.id, {
  // Invitations are matched by email address, so an unverified account must not
  // be able to obtain a token and accept someone else's invitation.
  authRule: "verified = true",
  listRule: "id = @request.auth.id",
  viewRule: "id = @request.auth.id",
  createRule: "", // public sign-up; the server proxies it
  updateRule: "id = @request.auth.id",
  deleteRule: null,
  oauth2: { enabled: false },
  mfa: { enabled: false },
  otp: { enabled: false },
  passwordAuth: { enabled: true, identityFields: ["email"] },
  authToken: { duration: 604800 }, // 7 days, renewed on each request
  verificationTemplate: {
    subject: "Verify your Carrot Tracker email",
    body: '<p>Hello,</p><p>Click <a href="{APP_URL}/auth/verify?token={TOKEN}">here</a> to verify your Carrot Tracker email address.</p><p>If you did not sign up, you can ignore this message.</p>',
  },
});
console.log("  updated users");

// ------------------------------------------------------------- trackers
await upsert({
  name: "trackers",
  type: "base",
  fields: [
    { name: "name", type: "text", required: true, max: 100 },
    rel("created_by", "users", { required: true }),
    ...autodates,
  ],
  indexes: ["CREATE INDEX `idx_trackers_created_by` ON `trackers` (`created_by`)"],
  listRule: `${AUTH} && ${MEMBER("id")}`,
  viewRule: `${AUTH} && ${MEMBER("id")}`,
  createRule: `${AUTH} && ${body("created_by")} = @request.auth.id`,
  updateRule: `${AUTH} && ${OWNER("id")}`,
  deleteRule: `${AUTH} && ${OWNER("id")}`,
});

// -------------------------------------------------- tracker_memberships
await upsert({
  name: "tracker_memberships",
  type: "base",
  fields: [
    rel("tracker", "trackers", { required: true, cascade: true }),
    rel("user", "users", { required: true, cascade: true }),
    {
      name: "role",
      type: "select",
      required: true,
      values: ["owner", "member"],
      maxSelect: 1,
    },
    rel("invited_by", "users"),
    { name: "joined", type: "autodate", onCreate: true, onUpdate: false },
  ],
  indexes: [
    "CREATE UNIQUE INDEX `idx_memberships_tracker_user` ON `tracker_memberships` (`tracker`, `user`)",
    "CREATE INDEX `idx_memberships_user` ON `tracker_memberships` (`user`)",
  ],
  listRule: `${AUTH} && ${MEMBER("tracker")}`,
  viewRule: `${AUTH} && ${MEMBER("tracker")}`,
  // Writes go through the server's superuser client: creating a membership is
  // always part of a larger atomic step (tracker bootstrap, invitation accept).
  createRule: null,
  updateRule: null,
  deleteRule: `${AUTH} && ${OWNER("tracker")} && role != "owner"`,
});

// -------------------------------------------------- tracker_invitations
await upsert({
  name: "tracker_invitations",
  type: "base",
  fields: [
    rel("tracker", "trackers", { required: true, cascade: true }),
    { name: "invited_email", type: "email", required: true },
    rel("invited_by", "users", { required: true }),
    {
      name: "token",
      type: "text",
      required: true,
      min: 40,
      max: 40,
      autogeneratePattern: "[a-z0-9]{40}",
    },
    { name: "expires_at", type: "date", required: true },
    {
      name: "status",
      type: "select",
      required: true,
      values: ["pending", "accepted", "declined", "expired"],
      maxSelect: 1,
    },
    { name: "accepted_at", type: "date" },
    // When the email last went out. Resending is throttled on it.
    { name: "last_sent_at", type: "date" },
    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
  ],
  indexes: [
    "CREATE UNIQUE INDEX `idx_invitations_token` ON `tracker_invitations` (`token`)",
    // Partial: one *pending* invite per email per tracker, but any number of
    // historical accepted/declined rows.
    "CREATE UNIQUE INDEX `idx_invitations_pending` ON `tracker_invitations` (`tracker`, `invited_email`) WHERE `status` = 'pending'",
    "CREATE INDEX `idx_invitations_email_status` ON `tracker_invitations` (`invited_email`, `status`)",
  ],
  listRule: `${AUTH} && (invited_email = @request.auth.email || ${OWNER("tracker")})`,
  viewRule: `${AUTH} && (invited_email = @request.auth.email || ${OWNER("tracker")})`,
  createRule: `${AUTH} && ${OWNER(body("tracker"))} && ${body("invited_by")} = @request.auth.id`,
  // Invitee accepts/declines; owner revokes. Identity fields are frozen.
  updateRule: `${AUTH} && (invited_email = @request.auth.email || ${OWNER("tracker")}) && ${body("tracker")}:isset = false && ${body("invited_email")}:isset = false && ${body("token")}:isset = false`,
  deleteRule: `${AUTH} && ${OWNER("tracker")}`,
});

// ------------------------------------------------------------- accounts
await upsert({
  name: "accounts",
  type: "base",
  fields: [
    rel("tracker", "trackers", { required: true, cascade: true }),
    { name: "name", type: "text", required: true, max: 255 },
    { name: "iban", type: "text", max: 34 },
    ...autodates,
  ],
  indexes: ["CREATE UNIQUE INDEX `idx_accounts_tracker_name` ON `accounts` (`tracker`, `name`)"],
  listRule: `${AUTH} && ${MEMBER("tracker")}`,
  viewRule: `${AUTH} && ${MEMBER("tracker")}`,
  createRule: `${AUTH} && ${OWNER(body("tracker"))}`,
  updateRule: `${AUTH} && ${OWNER("tracker")}`,
  deleteRule: `${AUTH} && ${OWNER("tracker")}`,
});

// ----------------------------------------------------------- categories
await upsert({
  name: "categories",
  type: "base",
  fields: [
    rel("tracker", "trackers", { required: true, cascade: true }),
    { name: "name", type: "text", required: true, max: 100 },
    {
      name: "type",
      type: "select",
      required: true,
      values: ["expense", "income"],
      maxSelect: 1,
    },
    { name: "emoji", type: "text", max: 16 },
    ...autodates,
  ],
  indexes: [
    "CREATE UNIQUE INDEX `idx_categories_tracker_type_name` ON `categories` (`tracker`, `type`, `name`)",
  ],
  listRule: `${AUTH} && ${MEMBER("tracker")}`,
  viewRule: `${AUTH} && ${MEMBER("tracker")}`,
  createRule: `${AUTH} && ${MEMBER(body("tracker"))}`,
  // Members may rename and remove categories, not only create them.
  updateRule: `${AUTH} && ${MEMBER("tracker")} && ${body("tracker")}:isset = false`,
  deleteRule: `${AUTH} && ${MEMBER("tracker")}`,
});

// ------------------------------------------------------------ merchants
await upsert({
  name: "merchants",
  type: "base",
  fields: [
    { name: "name", type: "text", required: true, max: 255 },
    { name: "domain", type: "text", max: 255 },
    { name: "logo_url", type: "url" },
    { name: "description", type: "text", max: 2000 },
    { name: "website_url", type: "url" },
    { name: "category", type: "text", max: 100 },
    // Normalized merchant key (src/lib/merchantKey.ts). Identity only: the
    // category a tracker uses for a merchant lives in category_rules.
    { name: "key", type: "text", max: 255 },
    ...autodates,
  ],
  indexes: [
    "CREATE UNIQUE INDEX `idx_merchants_name` ON `merchants` (`name`)",
    "CREATE UNIQUE INDEX `idx_merchants_key` ON `merchants` (`key`) WHERE `key` != ''",
  ],
  // Globally readable reference data. Writes go through the server only, so one
  // user cannot edit or delete entries every other user depends on.
  listRule: AUTH,
  viewRule: AUTH,
  createRule: null,
  updateRule: null,
  deleteRule: null,
});

// -------------------------------------------------- recurring_templates
await upsert({
  name: "recurring_templates",
  type: "base",
  fields: [
    rel("tracker", "trackers", { required: true, cascade: true }),
    rel("user", "users", { required: true, cascade: true }),
    rel("account", "accounts"),
    {
      name: "type",
      type: "select",
      required: true,
      values: ["expense", "income"],
      maxSelect: 1,
    },
    { name: "description", type: "text", required: true, max: 500 },
    { name: "amount", type: "number", required: true, min: 0.01, max: 99999999.99 },
    { name: "category", type: "text", required: true, max: 100 },
    {
      name: "frequency",
      type: "select",
      required: true,
      values: ["daily", "weekly", "monthly", "yearly"],
      maxSelect: 1,
    },
    dateOnly("start_date", true),
    dateOnly("end_date"),
    { name: "excluded_dates", type: "json", maxSize: 200000 },
    // Schedule detail. Empty/0 reproduces the original behaviour: interval 1,
    // anchor on the start date's day, no weekend roll, default tolerances.
    { name: "interval", type: "number", min: 0, max: 52, onlyInt: true },
    { name: "anchor_day", type: "number", min: 0, max: 31, onlyInt: true },
    {
      name: "weekend_roll",
      type: "select",
      values: ["none", "following", "preceding"],
      maxSelect: 1,
    },
    { name: "tolerance_days", type: "number", min: 0, max: 15, onlyInt: true },
    { name: "amount_tolerance", type: "number", min: 0, max: 99999999.99 },
    // No occurrence before this date is generated: the history a series was
    // converted from is already recorded by real rows.
    dateOnly("generate_from"),
    ...autodates,
  ],
  indexes: [
    "CREATE INDEX `idx_recurring_tracker_type` ON `recurring_templates` (`tracker`, `type`)",
    "CREATE INDEX `idx_recurring_tracker_start` ON `recurring_templates` (`tracker`, `start_date`)",
  ],
  listRule: `${AUTH} && ${MEMBER("tracker")}`,
  viewRule: `${AUTH} && ${MEMBER("tracker")}`,
  createRule: `${AUTH} && ${MEMBER(body("tracker"))} && ${body("user")} = @request.auth.id`,
  updateRule: `${AUTH} && ${MEMBER("tracker")} && ${body("tracker")}:isset = false`,
  deleteRule: `${AUTH} && ${MEMBER("tracker")}`,
});

// ---------------------------------------------------------- transactions
// One collection for expenses and incomes. This is what lets trips, the
// categorization log and transfer links reference a transaction with an
// ordinary relation, with cascade and expand, rather than a bare id.
await upsert({
  name: "transactions",
  type: "base",
  fields: [
    rel("tracker", "trackers", { required: true, cascade: true }),
    rel("user", "users", { required: true, cascade: true }),
    rel("account", "accounts"),
    {
      name: "type",
      type: "select",
      required: true,
      values: ["expense", "income"],
      maxSelect: 1,
    },
    { name: "description", type: "text", required: true, max: 500 },
    { name: "amount", type: "number", required: true, min: 0.01, max: 99999999.99 },
    { name: "category", type: "text", required: true, max: 100 },
    {
      name: "category_source",
      type: "select",
      required: true,
      values: ["ai", "keyword", "merchant", "manual"],
      maxSelect: 1,
    },
    dateOnly("transaction_date", true),
    { name: "reconciled", type: "bool" },
    // Deleting a template removes the occurrences it generated.
    rel("recurring", "recurring_templates", { cascade: true }),
    rel("merchant", "merchants"),
    // The bank's own id for a row synced through open banking. Makes the sync
    // idempotent: the same booking is never imported twice into one account.
    { name: "external_id", type: "text", max: 255 },
    // The bank's remittance information for a synced booking, kept verbatim
    // (trimmed) because the description holds only the counterparty.
    { name: "remittance", type: "text", max: 500 },
    // confirmed: the user chose it (or a rule they taught). suggested: automatic
    // with high confidence. review: automatic with low confidence. Empty on
    // rows older than the field reads as confirmed when manual, else suggested.
    {
      name: "category_status",
      type: "select",
      values: ["confirmed", "suggested", "review"],
      maxSelect: 1,
    },
    // Created by recurring materialization and not yet confirmed by a booking.
    // Cleared when a bank or statement row merges into it.
    { name: "generated", type: "bool" },
    // A gift for someone in the same tracker: until this day only `user` sees
    // the description and merchant. The amount still counts everywhere.
    dateOnly("surprise_until"),
    ...autodates,
  ],
  indexes: [
    "CREATE UNIQUE INDEX `idx_tx_account_external` ON `transactions` (`account`, `external_id`) WHERE `external_id` != ''",
    // Makes recurring materialization idempotent: one row per template per date.
    "CREATE UNIQUE INDEX `idx_tx_recurring_date` ON `transactions` (`recurring`, `transaction_date`) WHERE `recurring` != ''",
    "CREATE INDEX `idx_tx_tracker_date` ON `transactions` (`tracker`, `transaction_date`)",
    "CREATE INDEX `idx_tx_tracker_type_date` ON `transactions` (`tracker`, `type`, `transaction_date`)",
    "CREATE INDEX `idx_tx_merchant` ON `transactions` (`merchant`)",
  ],
  listRule: `${AUTH} && ${MEMBER("tracker")}`,
  viewRule: `${AUTH} && ${MEMBER("tracker")}`,
  createRule: `${AUTH} && ${MEMBER(body("tracker"))} && ${body("user")} = @request.auth.id`,
  updateRule: `${AUTH} && ${MEMBER("tracker")} && ${body("tracker")}:isset = false`,
  deleteRule: `${AUTH} && ${MEMBER("tracker")}`,
});

// -------------------------------------------------- recurring_dismissals
// Recurring suggestions a member turned down, so detection stops offering them.
await upsert({
  name: "recurring_dismissals",
  type: "base",
  fields: [
    rel("tracker", "trackers", { required: true, cascade: true }),
    rel("user", "users", { required: true, cascade: true }),
    { name: "type", type: "select", required: true, values: ["expense", "income"], maxSelect: 1 },
    { name: "merchant_key", type: "text", required: true, max: 200 },
    { name: "amount", type: "number", min: 0, max: 99999999.99 },
    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
  ],
  indexes: ["CREATE INDEX `idx_dismissals_tracker` ON `recurring_dismissals` (`tracker`)"],
  listRule: `${AUTH} && ${MEMBER("tracker")}`,
  viewRule: `${AUTH} && ${MEMBER("tracker")}`,
  createRule: `${AUTH} && ${MEMBER(body("tracker"))} && ${body("user")} = @request.auth.id`,
  updateRule: null,
  deleteRule: `${AUTH} && ${MEMBER("tracker")}`,
});

// -------------------------------------------------------- transfer_links
await upsert({
  name: "transfer_links",
  type: "base",
  fields: [
    rel("tracker", "trackers", { required: true, cascade: true }),
    rel("expense", "transactions", { required: true, cascade: true }),
    rel("income", "transactions", { required: true, cascade: true }),
    { name: "confidence", type: "number", onlyInt: true, min: 0, max: 100 },
    {
      name: "matched_by",
      type: "select",
      required: true,
      values: ["auto", "manual"],
      maxSelect: 1,
    },
    {
      name: "status",
      type: "select",
      required: true,
      values: ["active", "unlinked"],
      maxSelect: 1,
    },
    rel("user", "users", { required: true }),
    ...autodates,
  ],
  indexes: [
    "CREATE UNIQUE INDEX `idx_transfer_expense` ON `transfer_links` (`expense`)",
    "CREATE UNIQUE INDEX `idx_transfer_income` ON `transfer_links` (`income`)",
    "CREATE INDEX `idx_transfer_tracker` ON `transfer_links` (`tracker`)",
  ],
  listRule: `${AUTH} && ${MEMBER("tracker")}`,
  viewRule: `${AUTH} && ${MEMBER("tracker")}`,
  createRule: `${AUTH} && ${MEMBER(body("tracker"))} && ${body("user")} = @request.auth.id`,
  updateRule: `${AUTH} && ${MEMBER("tracker")} && ${body("tracker")}:isset = false`,
  deleteRule: `${AUTH} && ${MEMBER("tracker")}`,
});

// ---------------------------------------------------------------- trips
const TRIP_ACCESS = `${AUTH} && ((${MEMBER("tracker")}) || (tracker = "" && user = @request.auth.id))`;
// `transactions` is a multi-relation, replacing the trip_transactions join
// table. Link and unlink use the `transactions+` / `transactions-` modifiers,
// and duplicates are impossible by construction.
await upsert({
  name: "trips",
  type: "base",
  fields: [
    rel("user", "users", { required: true, cascade: true }),
    rel("tracker", "trackers", { required: true, cascade: true }),
    { name: "title", type: "text", required: true, max: 200 },
    { name: "description", type: "text", max: 2000 },
    { name: "cover_photo_url", type: "url" },
    dateOnly("start_date"),
    dateOnly("end_date"),
    rel("transactions", "transactions", { many: true }),
    ...autodates,
  ],
  indexes: [
    "CREATE INDEX `idx_trips_user` ON `trips` (`user`)",
    "CREATE INDEX `idx_trips_tracker` ON `trips` (`tracker`)",
  ],
  // Trips are shared by every member of their tracker. A legacy trip with no
  // tracker stays visible to its creator alone. Neither the tracker nor the
  // creator can be changed by an update.
  listRule: TRIP_ACCESS,
  viewRule: TRIP_ACCESS,
  createRule: `${AUTH} && ${body("user")} = @request.auth.id && ${MEMBER(body("tracker"))}`,
  updateRule: `${TRIP_ACCESS} && (${body("tracker")}:isset = false || ${body("tracker")} = tracker) && (${body("user")}:isset = false || ${body("user")} = user)`,
  deleteRule: TRIP_ACCESS,
});

// -------------------------------------------------------------- budgets
// A spending limit for a goal or a season. Bookings count when their category
// is in `categories` and their date in the current period, or when they were
// added by hand (`transactions`). `excluded` takes a category match back out.
await upsert({
  name: "budgets",
  type: "base",
  fields: [
    rel("user", "users", { required: true, cascade: true }),
    rel("tracker", "trackers", { required: true, cascade: true }),
    { name: "title", type: "text", required: true, max: 200 },
    { name: "emoji", type: "text", max: 16 },
    { name: "amount", type: "number", required: true, min: 0.01 },
    {
      name: "period",
      type: "select",
      required: true,
      maxSelect: 1,
      values: ["range", "monthly", "yearly"],
    },
    dateOnly("start_date"),
    dateOnly("end_date"),
    { name: "categories", type: "json", maxSize: 4000 },
    rel("transactions", "transactions", { many: true }),
    rel("excluded", "transactions", { many: true }),
    { name: "ask_on_match", type: "bool" },
    { name: "notify_each", type: "bool" },
    { name: "warn_at", type: "number", min: 0, max: 100, onlyInt: true },
    // Shows the planned item list (gifts per person, things to buy).
    { name: "items_enabled", type: "bool" },
    // Booking id -> the part of it that counts, when not all of it does.
    { name: "amounts", type: "json", maxSize: 20000 },
    ...autodates,
  ],
  indexes: ["CREATE INDEX `idx_budgets_tracker` ON `budgets` (`tracker`)"],
  // Shared by every member of the tracker, like trips. Tracker and creator are fixed.
  listRule: `${AUTH} && ${MEMBER("tracker")}`,
  viewRule: `${AUTH} && ${MEMBER("tracker")}`,
  createRule: `${AUTH} && ${body("user")} = @request.auth.id && ${MEMBER(body("tracker"))}`,
  updateRule: `${AUTH} && ${MEMBER("tracker")} && (${body("tracker")}:isset = false || ${body("tracker")} = tracker) && (${body("user")}:isset = false || ${body("user")} = user)`,
  deleteRule: `${AUTH} && ${MEMBER("tracker")}`,
});

// --------------------------------------------------------- budget_items
// A planned purchase inside a budget (a gift list entry), ticked off by
// linking the bookings that paid for it.
await upsert({
  name: "budget_items",
  type: "base",
  fields: [
    rel("budget", "budgets", { required: true, cascade: true }),
    rel("tracker", "trackers", { required: true, cascade: true }),
    { name: "title", type: "text", required: true, max: 200 },
    { name: "note", type: "text", max: 500 },
    { name: "planned_amount", type: "number", min: 0 },
    { name: "done", type: "bool" },
    rel("transactions", "transactions", { many: true }),
    // Who planned a surprise item; only they see its title and note until then.
    rel("owner", "users"),
    dateOnly("surprise_until"),
    ...autodates,
  ],
  indexes: [
    "CREATE INDEX `idx_budget_items_budget` ON `budget_items` (`budget`)",
    "CREATE INDEX `idx_budget_items_tracker` ON `budget_items` (`tracker`)",
  ],
  listRule: `${AUTH} && ${MEMBER("tracker")}`,
  viewRule: `${AUTH} && ${MEMBER("tracker")}`,
  createRule: `${AUTH} && ${MEMBER(body("tracker"))} && ${body("budget")}.tracker = ${body("tracker")}`,
  updateRule: `${AUTH} && ${MEMBER("tracker")} && (${body("tracker")}:isset = false || ${body("tracker")} = tracker) && (${body("budget")}:isset = false || ${body("budget")} = budget)`,
  deleteRule: `${AUTH} && ${MEMBER("tracker")}`,
});

// --------------------------------------------------- categorization_log
await upsert({
  name: "categorization_log",
  type: "base",
  fields: [
    rel("tracker", "trackers", { required: true, cascade: true }),
    rel("transaction", "transactions", { required: true, cascade: true }),
    { name: "ai_category", type: "text", required: true, max: 100 },
    { name: "ai_confidence", type: "number", min: 0, max: 1 },
    { name: "ai_reason", type: "text", max: 2000 },
    { name: "ai_merchant_suggestion", type: "text", max: 255 },
    { name: "ai_model", type: "text", max: 100 },
    { name: "user_corrected_category", type: "text", max: 100 },
    rel("user", "users", { required: true }),
    {
      name: "source",
      type: "select",
      values: ["rule", "history", "ai", "brand", "keyword", "fallback"],
      maxSelect: 1,
    },
    { name: "merchant_key", type: "text", max: 255 },
    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
  ],
  indexes: [
    "CREATE UNIQUE INDEX `idx_catlog_transaction` ON `categorization_log` (`transaction`)",
    "CREATE INDEX `idx_catlog_tracker_created` ON `categorization_log` (`tracker`, `created`)",
  ],
  listRule: `${AUTH} && ${MEMBER("tracker")}`,
  viewRule: `${AUTH} && ${MEMBER("tracker")}`,
  // Written by the AI service via the superuser client only.
  createRule: null,
  updateRule: null,
  deleteRule: null,
});

// ------------------------------------------------------- category_rules
// What a tracker taught by correcting a category: merchant key -> category.
// Written through the user's own client, so the membership rules apply.
await upsert({
  name: "category_rules",
  type: "base",
  fields: [
    rel("tracker", "trackers", { required: true, cascade: true }),
    {
      name: "type",
      type: "select",
      required: true,
      values: ["expense", "income"],
      maxSelect: 1,
    },
    { name: "merchant_key", type: "text", required: true, max: 255 },
    { name: "category", type: "text", required: true, max: 100 },
    rel("user", "users"),
    ...autodates,
  ],
  indexes: [
    "CREATE UNIQUE INDEX `idx_category_rules_key` ON `category_rules` (`tracker`, `type`, `merchant_key`)",
  ],
  listRule: `${AUTH} && ${MEMBER("tracker")}`,
  viewRule: `${AUTH} && ${MEMBER("tracker")}`,
  createRule: `${AUTH} && ${MEMBER(body("tracker"))}`,
  updateRule: `${AUTH} && ${MEMBER("tracker")} && ${body("tracker")}:isset = false`,
  deleteRule: `${AUTH} && ${MEMBER("tracker")}`,
});

// ----------------------------------------------------- tracker_settings
// Superuser-only: this row holds `ai_api_key` and `jev_api_key`, which no
// tracker member should be able to read through the API.
await upsert({
  name: "tracker_settings",
  type: "base",
  fields: [
    rel("tracker", "trackers", { required: true, cascade: true }),
    { name: "ai_enabled", type: "bool" },
    { name: "ai_model", type: "text", max: 100 },
    { name: "ai_custom_prompt", type: "text", max: 5000 },
    { name: "ai_base_url", type: "url" },
    // Encrypted at rest (src/server/secrets.ts), hence longer than any key.
    { name: "ai_api_key", type: "text", max: 1000, hidden: true },
    // Empty means "auto": Jev when a Jev key is available, else LiteLLM.
    { name: "ai_provider", type: "select", values: ["auto", "litellm", "jev"], maxSelect: 1 },
    { name: "jev_model", type: "text", max: 100 },
    { name: "jev_api_key", type: "text", max: 1000, hidden: true },
    ...autodates,
  ],
  indexes: ["CREATE UNIQUE INDEX `idx_settings_tracker` ON `tracker_settings` (`tracker`)"],
  listRule: null,
  viewRule: null,
  createRule: null,
  updateRule: null,
  deleteRule: null,
});

// ----------------------------------------------------------- api_tokens
// Personal access tokens for the MCP endpoint. Only a SHA-256 of the token is
// stored; the plaintext is shown once on creation. Lookup by hash happens
// before anyone is authenticated, so it goes through the superuser client, and
// so does creation (the hash is computed server-side). A user can list and
// revoke their own tokens.
await upsert({
  name: "api_tokens",
  type: "base",
  fields: [
    rel("user", "users", { required: true, cascade: true }),
    rel("tracker", "trackers", { required: true, cascade: true }),
    { name: "name", type: "text", required: true, max: 100 },
    { name: "token_hash", type: "text", required: true, min: 64, max: 64, hidden: true },
    { name: "token_prefix", type: "text", required: true, max: 16 },
    { name: "last_used", type: "date" },
    ...autodates,
  ],
  indexes: [
    "CREATE UNIQUE INDEX `idx_api_tokens_hash` ON `api_tokens` (`token_hash`)",
    "CREATE INDEX `idx_api_tokens_user` ON `api_tokens` (`user`)",
  ],
  listRule: `${AUTH} && user = @request.auth.id`,
  viewRule: `${AUTH} && user = @request.auth.id`,
  createRule: null,
  updateRule: null,
  deleteRule: `${AUTH} && user = @request.auth.id`,
});

// ------------------------------------------------------ bank_connections
// One open-banking consent (Enable Banking session) for one bank login. Holds
// the session id, which together with the app key reads the user's bank data,
// so it is hidden and every write goes through the server: members can see
// that a connection exists and when it last synced, nothing more.
await upsert({
  name: "bank_connections",
  type: "base",
  fields: [
    rel("tracker", "trackers", { required: true, cascade: true }),
    // Whose consent this is. Scheduled syncs run as this user.
    rel("user", "users", { required: true, cascade: true }),
    { name: "aspsp_name", type: "text", required: true, max: 200 },
    { name: "aspsp_country", type: "text", required: true, min: 2, max: 2 },
    {
      name: "status",
      type: "select",
      required: true,
      values: ["pending", "active", "expired", "revoked", "error"],
      maxSelect: 1,
    },
    { name: "auth_state", type: "text", max: 64, hidden: true },
    { name: "session_id", type: "text", max: 100, hidden: true },
    { name: "valid_until", type: "date" },
    { name: "last_synced", type: "date" },
    { name: "last_error", type: "text", max: 1000 },
    ...autodates,
  ],
  indexes: [
    "CREATE INDEX `idx_bank_connections_tracker` ON `bank_connections` (`tracker`)",
    "CREATE INDEX `idx_bank_connections_state` ON `bank_connections` (`auth_state`)",
  ],
  listRule: `${AUTH} && ${MEMBER("tracker")}`,
  viewRule: `${AUTH} && ${MEMBER("tracker")}`,
  createRule: null,
  updateRule: null,
  deleteRule: null,
});

// --------------------------------------------------------- bank_accounts
// An account the bank exposed under a connection (an N26 Space shows up as
// its own account), and which Carrot Tracker account its bookings go into.
await upsert({
  name: "bank_accounts",
  type: "base",
  fields: [
    rel("tracker", "trackers", { required: true, cascade: true }),
    rel("connection", "bank_connections", { required: true, cascade: true }),
    // Empty until the user picks where this account's bookings belong.
    rel("account", "accounts"),
    { name: "uid", type: "text", required: true, max: 100, hidden: true },
    { name: "iban", type: "text", max: 34 },
    // The bank's own label for the account; custom_name, when set, wins.
    { name: "name", type: "text", max: 255 },
    { name: "custom_name", type: "text", max: 100 },
    // Product, details and account type the bank reports, for telling accounts apart.
    { name: "details", type: "text", max: 255 },
    { name: "currency", type: "text", max: 3 },
    { name: "balance", type: "number" },
    { name: "balance_at", type: "date" },
    { name: "sync_enabled", type: "bool" },
    // Nothing booked before this is imported, so history that already came in
    // through a CSV upload is not duplicated.
    dateOnly("sync_from"),
    dateOnly("last_booking_date"),
    { name: "last_synced", type: "date" },
    { name: "last_error", type: "text", max: 1000 },
    ...autodates,
  ],
  indexes: [
    "CREATE UNIQUE INDEX `idx_bank_accounts_connection_uid` ON `bank_accounts` (`connection`, `uid`)",
    "CREATE INDEX `idx_bank_accounts_tracker` ON `bank_accounts` (`tracker`)",
  ],
  listRule: `${AUTH} && ${MEMBER("tracker")}`,
  viewRule: `${AUTH} && ${MEMBER("tracker")}`,
  createRule: null,
  updateRule: null,
  deleteRule: null,
});

// --------------------------------------------------- apply rules (pass 2)
console.log("\napplying API rules");
for (const [collectionId, name, rules] of pendingRules) {
  await pb.collections.update(collectionId, rules);
  console.log(`  rules set on ${name}`);
}

// ------------------------------------------------------------- export
const NAMES = [
  "users",
  "trackers",
  "tracker_memberships",
  "tracker_invitations",
  "accounts",
  "categories",
  "merchants",
  "recurring_templates",
  "transactions",
  "transfer_links",
  "trips",
  "categorization_log",
  "category_rules",
  "tracker_settings",
  "api_tokens",
  "bank_connections",
  "bank_accounts",
  "recurring_dismissals",
  "budgets",
  "budget_items",
];

const all = await pb.collections.getFullList({ sort: "created" });
const ours = NAMES.map((n) => {
  const c = all.find((x) => x.name === n);
  if (!c) throw new Error(`missing collection after build: ${n}`);
  return c;
});

// Prettier formats committed JSON, so match its output (2-space, trailing NL).
writeFileSync("pocketbase/schema.json", `${JSON.stringify(ours, null, 2)}\n`);
console.log(`\nexported ${ours.length} collections to pocketbase/schema.json`);
