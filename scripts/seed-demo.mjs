/**
 * Seeds a demo user with realistic German data, so every screen has something
 * to show in screenshots and manual checks.
 *
 *   APP_URL=http://localhost:4321 node --env-file=.env scripts/seed-demo.mjs
 *
 * Goes through the app's own API, like the browser, and uses the PocketBase
 * superuser from .env only for what the API deliberately does not offer:
 * verifying the user, flagging rows for review, a fake bank connection and a
 * pending invitation (no email is sent).
 *
 * Creates the tracker "Household" with three accounts (one linked to a fake
 * N26 connection with a balance), about three months of bookings, recurring
 * series (rent, subscriptions, salary, a quarterly insurance, one that ends),
 * payments that look recurring but are no series yet, transfers to savings,
 * rows the AI was unsure about, a past, a current and an upcoming trip.
 *
 * SEED_EMAIL and SEED_PASSWORD pick the user. If it exists, the script only
 * prints the credentials, unless SEED_RESET=1, which empties its tracker
 * first. Pass the printed E2E_EMAIL and E2E_PASSWORD to `npm run screenshots`.
 */
import { randomBytes } from "node:crypto";

import PocketBase from "pocketbase";

const APP = process.env.APP_URL ?? "http://localhost:4321";
const EMAIL = process.env.SEED_EMAIL ?? "demo@example.test";
const PASSWORD = process.env.SEED_PASSWORD ?? "demo-password-123";
const RESET = process.env.SEED_RESET === "1";

// ------------------------------------------------------------------ helpers
const jar = new Map();

/** Calls the app's API with the session cookie; returns `data` unless `raw`. */
async function call(method, path, body, { raw = false } = {}) {
  const res = await fetch(`${APP}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  for (const raw of res.headers.getSetCookie?.() ?? []) {
    const [pair] = raw.split(";");
    const i = pair.indexOf("=");
    jar.set(pair.slice(0, i), pair.slice(i + 1));
  }
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text}`);
  return raw ? json : (json?.data ?? json);
}

const iso = (d) => d.toISOString().slice(0, 10);

/** `YYYY-MM-DD`, `offset` days from today. */
const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return iso(d);
};

/** The `dom`th of the month `monthsBack` months ago. */
const monthDay = (monthsBack, dom) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - monthsBack);
  d.setDate(dom);
  return iso(d);
};

// A tiny deterministic PRNG, so every run seeds the same history.
let state = 42;
const rand = () => {
  state = (state * 1103515245 + 12345) % 2 ** 31;
  return state / 2 ** 31;
};
const pick = (list) => list[Math.floor(rand() * list.length)];
const between = (min, max) => Math.round((min + rand() * (max - min)) * 100) / 100;

// --------------------------------------------------------------------- user
const admin = new PocketBase(process.env.POCKETBASE_URL ?? "http://127.0.0.1:8090");
await admin
  .collection("_superusers")
  .authWithPassword(process.env.POCKETBASE_ADMIN_EMAIL, process.env.POCKETBASE_ADMIN_PASSWORD);

const findUser = () =>
  admin
    .collection("users")
    .getFirstListItem(admin.filter("email = {:email}", { email: EMAIL }))
    .catch(() => null);

let user = await findUser();
const isNew = !user;
if (isNew) {
  await call("POST", "/api/auth/signup", {
    email: EMAIL,
    password: PASSWORD,
    passwordConfirm: PASSWORD,
  });
  user = await findUser();
}
if (!user.verified || !user.name) {
  await admin.collection("users").update(user.id, { verified: true, name: "Max" });
}

const printCredentials = () => {
  console.log(`E2E_EMAIL=${EMAIL}`);
  console.log(`E2E_PASSWORD=${PASSWORD}`);
};

await call("POST", "/api/auth/login", { email: EMAIL, password: PASSWORD });
const { currentTrackerId: trackerId } = await call("GET", "/api/trackers", undefined, {
  raw: true,
});

if (!isNew && !RESET) {
  console.log(`Demo user exists (SEED_RESET=1 to reseed):`);
  printCredentials();
  process.exit(0);
}

// -------------------------------------------------------------------- reset
if (!isNew) {
  // Transactions and series through the API, the rest of the tracker's own
  // records through the superuser, children before parents.
  await call("POST", "/api/admin/clear-data");
  const byTracker = admin.filter("tracker = {:t}", { t: trackerId });
  for (const name of [
    "trips",
    "bank_accounts",
    "bank_connections",
    "accounts",
    "tracker_invitations",
    "recurring_dismissals",
  ]) {
    const rows = await admin.collection(name).getFullList({ filter: byTracker, fields: "id" });
    for (const row of rows) await admin.collection(name).delete(row.id);
  }
}

await admin.collection("trackers").update(trackerId, { name: "Household" });

// ----------------------------------------------------------------- accounts
const main = await call("POST", "/api/accounts", {
  name: "N26 Main",
  iban: "DE89370400440532013000",
});
const savings = await call("POST", "/api/accounts", {
  name: "N26 Savings",
  iban: "DE89370400440532013001",
});
const visa = await call("POST", "/api/accounts", { name: "DKB Visa", iban: null });

// A fake, already authorised bank connection for the Bank sync settings. It
// has no session, so a sync would fail: it is only there to be looked at.
const connection = await admin.collection("bank_connections").create({
  tracker: trackerId,
  user: user.id,
  aspsp_name: "N26",
  aspsp_country: "DE",
  status: "active",
  valid_until: `${day(74)} 00:00:00.000Z`,
  last_synced: `${day(0)} 06:12:00.000Z`,
});
for (const [account, uid, name, balance, isSynced] of [
  [main, "demo-n26-main", "N26 Girokonto", 4218.37, true],
  [savings, "demo-n26-savings", "N26 Spaces", 11250.0, false],
]) {
  await admin.collection("bank_accounts").create({
    tracker: trackerId,
    connection: connection.id,
    account: account.id,
    uid,
    iban: account.iban,
    name,
    currency: "EUR",
    balance,
    balance_at: `${day(0)} 06:12:00.000Z`,
    sync_enabled: isSynced,
    sync_from: day(-90),
    last_booking_date: day(-1),
    last_synced: `${day(0)} 06:12:00.000Z`,
  });
}

// ------------------------------------------------------------------- series
// Past occurrences materialize when a list is read.
const series = [
  ["income", "Gehalt Muster GmbH", 3950, "salary", 1, 1, main.id, null],
  ["income", "Kindergeld", 255, "other", 10, 1, main.id, null],
  ["expense", "Miete Leopoldstraße", 960, "bills", 1, 1, main.id, null],
  ["expense", "Netflix", 15.99, "entertainment", 13, 1, main.id, null],
  ["expense", "Spotify Family", 17.99, "entertainment", 16, 1, main.id, "2027-03-16"],
  ["expense", "Stadtwerke München Strom", 84, "bills", 5, 1, main.id, null],
  ["expense", "Vodafone Handyvertrag", 24.99, "bills", 20, 1, main.id, null],
  ["expense", "Fitnessstudio FitX", 29.9, "health", 3, 1, visa.id, null],
  ["expense", "Haftpflichtversicherung", 64.8, "bills", 15, 3, main.id, null],
];
for (const [type, description, amount, category, dom, interval, accountId, endDate] of series) {
  await call("POST", "/api/recurring", {
    type,
    description,
    amount,
    category,
    frequency: "monthly",
    interval,
    startDate: monthDay(3, dom),
    endDate,
    accountId,
    anchorDay: dom,
  });
}

// ----------------------------------------------------------------- bookings
const created = [];
const add = async (type, description, amount, category, date, accountId = main.id) => {
  const tx = await call("POST", "/api/transactions", {
    type,
    description,
    amount,
    category,
    date,
    accountId,
  });
  created.push(tx);
  return tx;
};

const flexible = [
  ["REWE Markt Leopoldstr.", "food", 18, 74],
  ["EDEKA Hofmann", "food", 12, 58],
  ["Lidl sagt Danke", "food", 9, 46],
  ["ALDI SÜD", "food", 11, 52],
  ["dm-drogerie markt", "health", 6, 32],
  ["Aral Tankstelle", "transport", 45, 78],
  ["MVG Isarcard", "transport", 4, 12],
  ["Amazon EU S.a.r.l.", "shopping", 14, 89],
  ["Lieferando.de", "food", 19, 42],
  ["Café Frischhut", "food", 6, 18],
  ["Apotheke am Markt", "health", 8, 36],
  ["Hugendubel", "shopping", 12, 35],
  ["Kino Mathäser", "entertainment", 11, 28],
];
for (let offset = -95; offset <= -1; offset++) {
  // About one booking every day and a half.
  if (rand() < 0.35) continue;
  const [description, category, min, max] = pick(flexible);
  await add(
    "expense",
    description,
    between(min, max),
    category,
    day(offset),
    rand() < 0.75 ? main.id : visa.id,
  );
}

const oneOffs = [
  ["expense", "IKEA Deutschland", 149.0, "shopping", -41],
  ["expense", "Zalando SE", 89.95, "shopping", -24, visa.id],
  ["expense", "Telekom Deutschland", 39.95, "bills", -45],
  ["expense", "Kartenzahlung 4711", 9.5, "other", -6, visa.id],
  ["income", "Erstattung Finanzamt", 412.37, "refund", -27],
  ["income", "Rechnung 2026-11 Webdesign", 850.0, "freelance", -12],
];
for (const [type, description, amount, category, offset, accountId] of oneOffs) {
  await add(type, description, amount, category, day(offset), accountId);
}

// Looks recurring, is not a series yet: shows up as a suggestion.
for (const monthsBack of [3, 2, 1, 0]) {
  if (monthDay(monthsBack, 8) < day(0)) {
    await add("expense", "Audible GmbH", 9.95, "entertainment", monthDay(monthsBack, 8), visa.id);
  }
  if (monthDay(monthsBack, 2) < day(0)) {
    await add("expense", "Urban Sports Club", 49, "health", monthDay(monthsBack, 2));
  }
}

// Transfers to savings: the same amount leaving one own account and arriving
// in the other on the same day.
for (const offset of [-73, -43, -13]) {
  await add("expense", "Übertrag Sparkonto", 600, "other", day(offset), main.id);
  await add("income", "Übertrag Sparkonto", 600, "other", day(offset), savings.id);
}

// Rows the categorization was unsure about, so the review hint has work.
for (const description of ["Kartenzahlung 4711", "Zalando SE", "Telekom Deutschland"]) {
  const row = created.find((t) => t.description === description);
  await admin
    .collection("transactions")
    .update(row.id, { category_source: "ai", category_status: "review" });
}

// -------------------------------------------------------------------- trips
async function trip(title, description, startOffset, endOffset, cover, bookings) {
  const t = await call("POST", "/api/trips", {
    title,
    description,
    startDate: day(startOffset),
    endDate: day(endOffset),
    coverPhotoUrl: cover,
  });
  const ids = [];
  for (const [type, desc, amount, category, offset] of bookings) {
    ids.push((await add(type, desc, amount, category, day(offset))).id);
  }
  if (ids.length) await call("POST", `/api/trips/${t.id}/transactions`, { transactionIds: ids });
  return t;
}

const berlin = await trip(
  "Berlin Weekend",
  "Christmas markets and the Philharmonie",
  -3,
  1,
  "https://images.unsplash.com/photo-1560969184-10fe8719e047?w=1200&q=70",
  [
    ["expense", "DB Fernverkehr München Berlin", 79.9, "transport", -3],
    ["expense", "Motel One Berlin-Alexanderplatz", 238, "other", -3],
    ["expense", "Weihnachtsmarkt Gendarmenmarkt", 24.5, "food", -2],
    ["expense", "Berliner Philharmoniker", 112, "entertainment", -2],
    ["expense", "Curry 36", 14.8, "food", -1],
    ["income", "Diana, Bahnticket", 79.9, "refund", -1],
  ],
);
await trip(
  "Hamburg Hafen",
  "Long weekend at the harbour",
  -48,
  -45,
  "https://images.unsplash.com/photo-1567359781514-3b964e2b04d6?w=1200&q=70",
  [
    ["expense", "FlixBus München Hamburg", 39.99, "transport", -48],
    ["expense", "25hours Hotel HafenCity", 312, "other", -48],
    ["expense", "Fischbrötchen Brücke 10", 11.5, "food", -47],
    ["expense", "Elbphilharmonie Plaza", 18, "entertainment", -46],
    ["expense", "Hafenrundfahrt Barkassen-Meyer", 36, "entertainment", -46],
  ],
);
await trip(
  "Ski trip Zillertal",
  "A week in Mayrhofen with friends",
  58,
  65,
  "https://images.unsplash.com/photo-1551524559-8af4e6624178?w=1200&q=70",
  [],
);

// --------------------------------------------------------------- invitation
// Written directly: the invite route would email the address.
await admin.collection("tracker_invitations").create({
  tracker: trackerId,
  invited_email: "lena@example.com",
  invited_by: user.id,
  token: randomBytes(20).toString("hex"),
  expires_at: `${day(7)} 00:00:00.000Z`,
  status: "pending",
  last_sent_at: new Date().toISOString().replace("T", " "),
});

// Read the list once so the series materialize their bookings, then link
// bookings to merchants (brand table and logos, no AI).
await call("GET", `/api/transactions?startDate=${day(-120)}&endDate=${day(0)}&perPage=1`);
await call("POST", "/api/admin/backfill-merchants", { useAi: false });

console.log(
  `Seeded ${created.length} bookings, ${series.length} series, 3 trips, 3 accounts, 1 bank connection.`,
);
printCredentials();
console.log(`Berlin trip: /dashboard/trips/${berlin.id}`);
