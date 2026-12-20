/**
 * End-to-end check that the PocketBase API rules actually enforce the
 * authorization model, exercised as two real users against a live instance.
 *
 *   npm run pb:verify
 *
 * This is a development tool, not part of `npm run ci`: it needs a running
 * PocketBase and it writes records. Run it after changing schema.json.
 */
import PocketBase from "pocketbase";

const URL = process.env.POCKETBASE_URL ?? "http://127.0.0.1:8090";
const admin = new PocketBase(URL);
admin.autoCancellation(false);
await admin
  .collection("_superusers")
  .authWithPassword(process.env.POCKETBASE_ADMIN_EMAIL, process.env.POCKETBASE_ADMIN_PASSWORD);

let pass = 0;
let fail = 0;

function check(name, ok, detail = "") {
  if (ok) {
    pass++;
    console.log(`  PASS  ${name}`);
  } else {
    fail++;
    console.log(`  FAIL  ${name}${detail ? ` -- ${detail}` : ""}`);
  }
}

/**
 * Asserts the call is rejected by the API rules. PocketBase answers a rule
 * denial with 403 or 404 on read/update/delete, but with a bare 400 (empty
 * error body) on create -- as opposed to a field validation failure, which is
 * a 400 carrying per-field error codes.
 */
async function denied(name, fn) {
  try {
    await fn();
    check(name, false, "expected denial, call succeeded");
  } catch (err) {
    const status = err?.status ?? 0;
    const fieldErrors = Object.keys(err?.response?.data ?? {});
    const ruleDenial =
      status === 403 || status === 404 || (status === 400 && fieldErrors.length === 0);
    check(name, ruleDenial, `expected a rule denial, got ${status} ${JSON.stringify(fieldErrors)}`);
  }
}

/** Asserts the call is rejected by field validation (400 naming the field). */
async function invalid(name, field, fn) {
  try {
    await fn();
    check(name, false, "expected validation failure, call succeeded");
  } catch (err) {
    const data = err?.response?.data ?? {};
    check(name, err?.status === 400 && field in data, `got ${err?.status} ${JSON.stringify(data)}`);
  }
}

async function allowed(name, fn) {
  try {
    const out = await fn();
    check(name, true);
    return out;
  } catch (err) {
    check(name, false, `${err?.status} ${JSON.stringify(err?.response?.data ?? {})}`);
    return null;
  }
}

const stamp = Date.now();
const users = {};

for (const who of ["alice", "bob"]) {
  const email = `${who}+${stamp}@example.test`;
  const rec = await admin.collection("users").create({
    email,
    password: "verify-password-123",
    passwordConfirm: "verify-password-123",
    name: who,
    verified: true, // the real flow verifies by email; short-circuited here
  });
  const client = new PocketBase(URL);
  client.autoCancellation(false);
  await client.collection("users").authWithPassword(email, "verify-password-123");
  users[who] = { id: rec.id, email, pb: client };
}

console.log("\nauth");
{
  const unverifiedEmail = `carol+${stamp}@example.test`;
  await admin.collection("users").create({
    email: unverifiedEmail,
    password: "verify-password-123",
    passwordConfirm: "verify-password-123",
    verified: false,
  });
  const client = new PocketBase(URL);
  client.autoCancellation(false);
  await denied("unverified user cannot obtain a token", () =>
    client.collection("users").authWithPassword(unverifiedEmail, "verify-password-123"),
  );
}

// Tracker bootstrap is a server-side (superuser) operation: the owner
// membership must exist, and only the superuser client may create it.
const tracker = await admin.collection("trackers").create({
  name: "Alice Tracker",
  created_by: users.alice.id,
});
await admin.collection("tracker_memberships").create({
  tracker: tracker.id,
  user: users.alice.id,
  role: "owner",
});

console.log("\ntracker isolation");
await allowed("owner reads own tracker", () =>
  users.alice.pb.collection("trackers").getOne(tracker.id),
);
await denied("non-member cannot read the tracker", () =>
  users.bob.pb.collection("trackers").getOne(tracker.id),
);
await denied("non-member cannot create a membership for themselves", () =>
  users.bob.pb.collection("tracker_memberships").create({
    tracker: tracker.id,
    user: users.bob.id,
    role: "member",
  }),
);

console.log("\ntransactions");
const tx = await allowed("member creates a transaction", () =>
  users.alice.pb.collection("transactions").create({
    tracker: tracker.id,
    user: users.alice.id,
    type: "expense",
    description: "Coffee",
    amount: 3.5,
    category: "food",
    category_source: "manual",
    transaction_date: "2026-09-09",
  }),
);
await denied("non-member cannot read another tracker's transaction", () =>
  users.bob.pb.collection("transactions").getOne(tx.id),
);
await denied("non-member cannot update it", () =>
  users.bob.pb.collection("transactions").update(tx.id, { amount: 999 }),
);
await denied("non-member cannot delete it", () =>
  users.bob.pb.collection("transactions").delete(tx.id),
);
{
  const list = await users.bob.pb.collection("transactions").getList(1, 50);
  check("non-member's list is empty", list.totalItems === 0, `got ${list.totalItems}`);
}
await denied("member cannot forge user_id on create", () =>
  users.alice.pb.collection("transactions").create({
    tracker: tracker.id,
    user: users.bob.id,
    type: "expense",
    description: "Forged",
    amount: 1,
    category: "food",
    category_source: "manual",
    transaction_date: "2026-09-09",
  }),
);

console.log("\ndate-only + amount validation");
await invalid("rejects a non-ISO transaction_date", "transaction_date", () =>
  users.alice.pb.collection("transactions").create({
    tracker: tracker.id,
    user: users.alice.id,
    type: "expense",
    description: "Bad date",
    amount: 1,
    category: "food",
    category_source: "manual",
    transaction_date: "09/09/2026",
  }),
);
await invalid("rejects a non-positive amount", "amount", () =>
  users.alice.pb.collection("transactions").create({
    tracker: tracker.id,
    user: users.alice.id,
    type: "expense",
    description: "Zero",
    amount: 0,
    category: "food",
    category_source: "manual",
    transaction_date: "2026-09-09",
  }),
);

console.log("\ncategory rules");
{
  const rule = await allowed("member creates a category rule", () =>
    users.alice.pb.collection("category_rules").create({
      tracker: tracker.id,
      type: "expense",
      merchant_key: "rewe",
      category: "food",
      user: users.alice.id,
    }),
  );
  await invalid("one rule per tracker, type and merchant key", "merchant_key", () =>
    users.alice.pb.collection("category_rules").create({
      tracker: tracker.id,
      type: "expense",
      merchant_key: "rewe",
      category: "shopping",
    }),
  );
  await denied("non-member cannot read another tracker's rule", () =>
    users.bob.pb.collection("category_rules").getOne(rule.id),
  );
  await denied("non-member cannot create a rule in another tracker", () =>
    users.bob.pb.collection("category_rules").create({
      tracker: tracker.id,
      type: "expense",
      merchant_key: "lidl",
      category: "food",
    }),
  );
  await denied("non-member cannot change another tracker's rule", () =>
    users.bob.pb.collection("category_rules").update(rule.id, { category: "other" }),
  );
  await denied("non-member cannot delete another tracker's rule", () =>
    users.bob.pb.collection("category_rules").delete(rule.id),
  );
  await denied("a rule cannot be moved into another tracker", () =>
    users.alice.pb.collection("category_rules").update(rule.id, { tracker: "aaaaaaaaaaaaaaa" }),
  );
  const leaked = await users.bob.pb.collection("category_rules").getFullList();
  check("a non-member sees no rules", leaked.length === 0, `saw ${leaked.length}`);
  await denied("members cannot write the categorization log", () =>
    users.alice.pb.collection("categorization_log").create({
      tracker: tracker.id,
      transaction: tx.id,
      ai_category: "food",
      user: users.alice.id,
      source: "ai",
    }),
  );
  await denied("members cannot write merchants", () =>
    users.alice.pb.collection("merchants").create({ name: `Forged ${stamp}`, key: "forged" }),
  );
}

console.log("\nsecrets");
await denied("member cannot read tracker_settings (holds the AI keys)", () =>
  users.alice.pb.collection("tracker_settings").getList(1, 1),
);
{
  const settings = await admin.collection("tracker_settings").create({
    tracker: tracker.id,
    ai_enabled: true,
    ai_api_key: "sk-secret-value",
    ai_provider: "jev",
    jev_api_key: "jev-secret-value",
  });
  const readBack = await admin.collection("tracker_settings").getOne(settings.id);
  // The superuser client must still see it: that is how the AI service loads
  // the per-tracker key. `hidden: true` only masks it from ordinary clients,
  // and members cannot reach this collection at all (asserted above).
  check("superuser client can read ai_api_key", readBack.ai_api_key === "sk-secret-value");
  check("superuser client can read jev_api_key", readBack.jev_api_key === "jev-secret-value");
  await denied("member cannot write the settings record", () =>
    users.alice.pb.collection("tracker_settings").update(settings.id, { ai_provider: "litellm" }),
  );
  await denied("member cannot read the settings record directly", () =>
    users.alice.pb.collection("tracker_settings").getOne(settings.id),
  );
}
await denied("member cannot write the global merchants table", () =>
  users.alice.pb.collection("merchants").create({ name: `Evil ${stamp}` }),
);
{
  const m = await admin
    .collection("merchants")
    .create({ name: `Rewe ${stamp}`, domain: "rewe.de" });
  const seen = await users.alice.pb.collection("merchants").getOne(m.id);
  check("members can read merchants", seen.name === `Rewe ${stamp}`);
}

console.log("\nrecurring materialization idempotency");
{
  const tmpl = await users.alice.pb.collection("recurring_templates").create({
    tracker: tracker.id,
    user: users.alice.id,
    type: "expense",
    description: "Rent",
    amount: 1200,
    category: "bills",
    frequency: "monthly",
    start_date: "2026-01-01",
    excluded_dates: [],
  });
  const occurrence = {
    tracker: tracker.id,
    user: users.alice.id,
    type: "expense",
    description: "Rent",
    amount: 1200,
    category: "bills",
    category_source: "manual",
    transaction_date: "2026-01-01",
    recurring: tmpl.id,
  };
  await users.alice.pb.collection("transactions").create(occurrence);
  let second = 0;
  try {
    await users.alice.pb.collection("transactions").create(occurrence);
  } catch (e) {
    second = e?.status ?? 0;
  }
  check(
    "duplicate occurrence is rejected by the partial unique index",
    second === 400,
    `got ${second}`,
  );

  // Two transactions with no template must not collide on the same date.
  await allowed("two non-recurring transactions may share a date", async () => {
    await users.alice.pb.collection("transactions").create({
      ...occurrence,
      recurring: "",
      description: "Ad-hoc A",
    });
    await users.alice.pb.collection("transactions").create({
      ...occurrence,
      recurring: "",
      description: "Ad-hoc B",
    });
  });

  // Deleting the template cascades to the rows it generated.
  const beforeDelete = await admin
    .collection("transactions")
    .getList(1, 1, { filter: `recurring = "${tmpl.id}"` });
  await users.alice.pb.collection("recurring_templates").delete(tmpl.id);
  const afterDelete = await admin
    .collection("transactions")
    .getList(1, 1, { filter: `recurring = "${tmpl.id}"` });
  check(
    "deleting a template cascades to its occurrences",
    beforeDelete.totalItems > 0 && afterDelete.totalItems === 0,
    `before=${beforeDelete.totalItems} after=${afterDelete.totalItems}`,
  );
}

console.log("\nbatch API");
{
  const batch = admin.createBatch();
  for (let i = 0; i < 60; i++) {
    batch.collection("transactions").create({
      tracker: tracker.id,
      user: users.alice.id,
      type: "expense",
      description: `Batch ${i}`,
      amount: 1 + i,
      category: "food",
      category_source: "ai",
      transaction_date: "2026-02-01",
    });
  }
  await allowed("batch of 60 creates succeeds (maxRequests raised above 50)", () => batch.send());
}

console.log("\ntrips multi-relation");
{
  const t = await users.alice.pb.collection("trips").create({
    user: users.alice.id,
    tracker: tracker.id,
    title: "Lisbon",
    transactions: [tx.id],
  });
  const withExpand = await users.alice.pb
    .collection("trips")
    .getOne(t.id, { expand: "transactions" });
  check(
    "trip.transactions is an array (multi-relation)",
    Array.isArray(t.transactions) && t.transactions.length === 1,
    JSON.stringify(t.transactions),
  );
  check("trip expands its linked transactions", withExpand.expand?.transactions?.length === 1);

  await users.alice.pb.collection("trips").update(t.id, { "transactions-": [tx.id] });
  const afterUnlink = await users.alice.pb.collection("trips").getOne(t.id);
  check("unlink via `transactions-` works", afterUnlink.transactions.length === 0);
}

console.log("\nrecurring dismissals are per tracker");
{
  const dismissal = await allowed("a member can dismiss a suggestion", () =>
    users.alice.pb.collection("recurring_dismissals").create({
      tracker: tracker.id,
      user: users.alice.id,
      type: "expense",
      merchant_key: "netflix",
      amount: 12.99,
    }),
  );
  await denied("a non-member cannot dismiss for the tracker", () =>
    users.bob.pb.collection("recurring_dismissals").create({
      tracker: tracker.id,
      user: users.bob.id,
      type: "expense",
      merchant_key: "spotify",
      amount: 9.99,
    }),
  );
  const seen = await users.bob.pb.collection("recurring_dismissals").getFullList();
  check("a non-member sees none of them", seen.length === 0, `saw ${seen.length}`);
  if (dismissal) {
    await denied("a non-member cannot remove one", () =>
      users.bob.pb.collection("recurring_dismissals").delete(dismissal.id),
    );
  }
}

console.log("\nmembership grants access");
{
  await admin.collection("tracker_memberships").create({
    tracker: tracker.id,
    user: users.bob.id,
    role: "member",
  });
  await allowed("new member can now read the transaction", () =>
    users.bob.pb.collection("transactions").getOne(tx.id),
  );
  await denied("plain member cannot create an account (owner-only)", () =>
    users.bob.pb.collection("accounts").create({ tracker: tracker.id, name: "Bob Account" }),
  );
  await allowed("owner can create an account", () =>
    users.alice.pb.collection("accounts").create({ tracker: tracker.id, name: "Main" }),
  );
}

console.log("\napi_tokens are private to their owner");
{
  const token = await admin.collection("api_tokens").create({
    user: users.alice.id,
    tracker: tracker.id,
    name: "verify",
    token_hash: "a".repeat(64),
    token_prefix: "ct_verify",
  });
  const own = await allowed("owner can list their tokens", () =>
    users.alice.pb.collection("api_tokens").getFullList(),
  );
  check(
    "token_hash is hidden from the owner",
    Array.isArray(own) && own.length === 1 && own[0].token_hash === undefined,
    JSON.stringify(own?.[0] ?? null),
  );
  const theirs = await users.bob.pb.collection("api_tokens").getFullList();
  check("another user sees none of them", theirs.length === 0, `saw ${theirs.length}`);
  await denied("a user cannot mint a token directly", () =>
    users.alice.pb.collection("api_tokens").create({
      user: users.alice.id,
      tracker: tracker.id,
      name: "forged",
      token_hash: "b".repeat(64),
      token_prefix: "ct_forged",
    }),
  );
  await denied("another user cannot revoke it", () =>
    users.bob.pb.collection("api_tokens").delete(token.id),
  );
  await allowed("the owner can revoke it", () =>
    users.alice.pb.collection("api_tokens").delete(token.id),
  );
}

const outsiderPb = new PocketBase(URL);
outsiderPb.autoCancellation(false);
// A second tracker of Alice's, for checks that records cannot change tracker.
const otherTracker = await admin
  .collection("trackers")
  .create({ name: "Alice Other", created_by: users.alice.id });
await admin
  .collection("tracker_memberships")
  .create({ tracker: otherTracker.id, user: users.alice.id, role: "owner" });

console.log("\nbank connections are server-managed");
{
  const conn = await admin.collection("bank_connections").create({
    tracker: tracker.id,
    user: users.alice.id,
    aspsp_name: "Verify Bank",
    aspsp_country: "AT",
    status: "active",
    session_id: "secret-session",
    auth_state: "secret-state",
  });
  const bankAccount = await admin.collection("bank_accounts").create({
    tracker: tracker.id,
    connection: conn.id,
    uid: "secret-uid",
    name: "Main",
  });
  const seen = await allowed("a member can see the tracker's connections", () =>
    users.bob.pb.collection("bank_connections").getOne(conn.id),
  );
  check(
    "session id and auth state are hidden",
    seen && seen.session_id === undefined && seen.auth_state === undefined,
    JSON.stringify(seen),
  );
  const seenAccount = await users.bob.pb.collection("bank_accounts").getOne(bankAccount.id);
  check("the bank's account uid is hidden", seenAccount.uid === undefined);
  await denied("a user cannot create a connection", () =>
    users.alice.pb.collection("bank_connections").create({
      tracker: tracker.id,
      user: users.alice.id,
      aspsp_name: "Forged",
      aspsp_country: "AT",
      status: "active",
    }),
  );
  await denied("even the owner cannot rewrite a connection", () =>
    users.alice.pb.collection("bank_connections").update(conn.id, { session_id: "other" }),
  );
  await denied("a user cannot repoint a bank account", () =>
    users.alice.pb.collection("bank_accounts").update(bankAccount.id, { account: "" }),
  );

  const outsider = outsiderPb;
  const email = `dave+${stamp}@example.test`;
  await admin.collection("users").create({
    email,
    password: "verify-password-123",
    passwordConfirm: "verify-password-123",
    verified: true,
  });
  await outsider.collection("users").authWithPassword(email, "verify-password-123");
  const leaked = await outsider.collection("bank_connections").getFullList();
  check("a non-member sees no connections", leaked.length === 0, `saw ${leaked.length}`);

  const account = await admin
    .collection("accounts")
    .getFirstListItem(`tracker = "${tracker.id}" && name = "Main"`);
  const synced = {
    tracker: tracker.id,
    user: users.alice.id,
    account: account.id,
    type: "expense",
    description: "Synced",
    amount: 1,
    category: "other",
    category_source: "keyword",
    transaction_date: "2026-01-01",
    external_id: "BANK-1",
  };
  await allowed("a synced row is stored with its bank id", () =>
    users.alice.pb.collection("transactions").create(synced),
  );
  await invalid("the same bank id cannot land in one account twice", "external_id", () =>
    users.alice.pb.collection("transactions").create(synced),
  );
}

console.log("\ntrips are shared within their tracker");
{
  // Bob is a member of the tracker by now; Dave (outsider) is not.
  const trip = await users.alice.pb.collection("trips").create({
    user: users.alice.id,
    tracker: tracker.id,
    title: "Shared trip",
  });
  await allowed("a co-member can read the trip", () =>
    users.bob.pb.collection("trips").getOne(trip.id),
  );
  await allowed("a co-member can attach a transaction", () =>
    users.bob.pb.collection("trips").update(trip.id, { "transactions+": [tx.id] }),
  );
  await denied("a non-member cannot read it", () => outsiderPb.collection("trips").getOne(trip.id));
  await denied("an update cannot move it to another tracker", () =>
    users.bob.pb.collection("trips").update(trip.id, { tracker: otherTracker.id }),
  );
  await denied("an update cannot change its creator", () =>
    users.bob.pb.collection("trips").update(trip.id, { user: users.bob.id }),
  );
  await denied("a member cannot create a trip in someone else's name", () =>
    users.bob.pb
      .collection("trips")
      .create({ user: users.alice.id, tracker: tracker.id, title: "Forged" }),
  );

  // A legacy trip without a tracker is its creator's alone.
  const legacy = await admin
    .collection("trips")
    .create({ user: users.alice.id, tracker: tracker.id, title: "Legacy" });
  // Required fields are only enforced on write through the API, so the
  // superuser clears it the way pre-scoping data looks.
  await admin
    .collection("trips")
    .update(legacy.id, { tracker: "" })
    .catch(() => null);
  const cleared = await admin.collection("trips").getOne(legacy.id);
  if (cleared.tracker === "") {
    await allowed("its creator still sees a trackerless trip", () =>
      users.alice.pb.collection("trips").getOne(legacy.id),
    );
    await denied("nobody else does", () => users.bob.pb.collection("trips").getOne(legacy.id));
  } else {
    check("(trackerless trips cannot be produced on this instance; skipped)", true);
  }
}

console.log("\nbudgets are shared within their tracker");
{
  const budget = await users.alice.pb.collection("budgets").create({
    user: users.alice.id,
    tracker: tracker.id,
    title: "Shared budget",
    amount: 500,
    period: "yearly",
  });
  await allowed("a co-member can read the budget", () =>
    users.bob.pb.collection("budgets").getOne(budget.id),
  );
  await allowed("a co-member can count a transaction in it", () =>
    users.bob.pb.collection("budgets").update(budget.id, { "transactions+": [tx.id] }),
  );
  await denied("a non-member cannot read it", () =>
    outsiderPb.collection("budgets").getOne(budget.id),
  );
  await denied("an update cannot move it to another tracker", () =>
    users.bob.pb.collection("budgets").update(budget.id, { tracker: otherTracker.id }),
  );
  await denied("a member cannot create a budget in someone else's name", () =>
    users.bob.pb.collection("budgets").create({
      user: users.alice.id,
      tracker: tracker.id,
      title: "Forged",
      amount: 1,
      period: "yearly",
    }),
  );
  const item = await users.bob.pb
    .collection("budget_items")
    .create({ budget: budget.id, tracker: tracker.id, title: "Mum" });
  await denied("a non-member cannot read its list", () =>
    outsiderPb.collection("budget_items").getOne(item.id),
  );
  await denied("a list item cannot claim another tracker than its budget's", () =>
    users.alice.pb
      .collection("budget_items")
      .create({ budget: budget.id, tracker: otherTracker.id, title: "Forged" }),
  );
}

console.log("\ninvitations and remittance");
{
  const invitation = await users.alice.pb.collection("tracker_invitations").create({
    tracker: tracker.id,
    invited_email: `erin+${stamp}@example.test`,
    invited_by: users.alice.id,
    expires_at: new Date(Date.now() + 86400000).toISOString(),
    status: "pending",
    last_sent_at: new Date().toISOString(),
  });
  await allowed("the owner can record a resend on last_sent_at", () =>
    users.alice.pb
      .collection("tracker_invitations")
      .update(invitation.id, { last_sent_at: new Date().toISOString() }),
  );
  await denied("a plain member cannot see the invitation", () =>
    users.bob.pb.collection("tracker_invitations").getOne(invitation.id),
  );
  await denied("a plain member cannot delete the owner's membership", async () => {
    const owner = await admin
      .collection("tracker_memberships")
      .getFirstListItem(admin.filter("tracker = {:t} && role = 'owner'", { t: tracker.id }));
    await users.bob.pb.collection("tracker_memberships").delete(owner.id);
  });
  const withText = await allowed("a transaction stores remittance text", () =>
    users.alice.pb.collection("transactions").create({
      tracker: tracker.id,
      user: users.alice.id,
      type: "expense",
      description: "Remitted",
      amount: 2,
      category: "other",
      category_source: "keyword",
      transaction_date: "2026-01-02",
      remittance: "SEPA reference 42",
    }),
  );
  check("remittance reads back", withText?.remittance === "SEPA reference 42");
  await invalid("remittance is capped at 500 characters", "remittance", () =>
    users.alice.pb.collection("transactions").create({
      tracker: tracker.id,
      user: users.alice.id,
      type: "expense",
      description: "Too long",
      amount: 2,
      category: "other",
      category_source: "keyword",
      transaction_date: "2026-01-02",
      remittance: "x".repeat(501),
    }),
  );
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
