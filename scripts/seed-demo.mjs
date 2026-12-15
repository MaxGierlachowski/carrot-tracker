/**
 * Seeds a demo user with realistic data, through the app's own API, so the
 * dashboard screens have something to show.
 *
 *   APP_URL=http://localhost:4411 node --env-file=.env scripts/seed-demo.mjs
 *
 * Creates (or reuses) SEED_EMAIL / SEED_PASSWORD, verifies it with the
 * PocketBase superuser from .env, renames its tracker to "Household" and adds
 * three accounts, about three months of German bookings, a few recurring
 * series, transfers between own accounts, a trip, and some rows the AI was
 * unsure about. With an existing user it only signs in and prints the
 * credentials, unless SEED_RESET=1, which clears the tracker first.
 */
import PocketBase from "pocketbase";

const APP = process.env.APP_URL ?? "http://localhost:4321";
const EMAIL = process.env.SEED_EMAIL ?? "demo+core@example.test";
const PASSWORD = process.env.SEED_PASSWORD ?? "demo-password-123";

const jar = [];
async function call(method, path, body) {
  const res = await fetch(`${APP}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Cookie: jar.join("; ") },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  for (const raw of res.headers.getSetCookie?.() ?? []) jar.push(raw.split(";")[0]);
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text}`);
  return json;
}

/** `YYYY-MM-DD`, `offset` days from today. */
const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};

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
if (!user.verified)
  await admin.collection("users").update(user.id, { verified: true, name: "Max" });

await call("POST", "/api/auth/login", { email: EMAIL, password: PASSWORD });
const { currentTrackerId } = await call("GET", "/api/trackers");

if (!isNew && process.env.SEED_RESET !== "1") {
  console.log(`Demo user exists: ${EMAIL} / ${PASSWORD} (SEED_RESET=1 to reseed)`);
  process.exit(0);
}
if (!isNew) await call("POST", "/api/admin/clear-data");

await admin.collection("trackers").update(currentTrackerId, { name: "Household" });

const accounts = {};
const existing = (await call("GET", "/api/accounts")).data;
for (const [name, iban] of [
  ["N26 Main", "DE89370400440532013000"],
  ["N26 Savings", "DE89370400440532013001"],
  ["Erste", "AT611904300234573201"],
]) {
  const found = existing.find((a) => a.name === name);
  accounts[name] = found?.id ?? (await call("POST", "/api/accounts", { name, iban })).data.id;
}

const main = accounts["N26 Main"];
const erste = accounts["Erste"];
const created = [];
const add = async (type, description, amount, category, offset, accountId = main) => {
  const { data } = await call("POST", "/api/transactions", {
    type,
    description,
    amount,
    category,
    date: day(offset),
    accountId,
  });
  created.push({ ...data, offset });
  return data;
};

// Weekly groceries and the everyday mix, spread over ~90 days.
const groceries = ["REWE Markt Leopoldstr.", "EDEKA Center", "Lidl sagt Danke", "ALDI SÜD"];
for (let offset = -88, i = 0; offset <= 0; offset += 4, i++) {
  await add("expense", groceries[i % groceries.length], 18 + ((i * 7.31) % 55), "food", offset);
}
const everyday = [
  ["expense", "Lieferando.de Pizza Bella", 27.5, "food", -2],
  ["expense", "DB Fernverkehr München Berlin", 79.9, "transport", -5, erste],
  ["expense", "Aral Tankstelle", 64.12, "transport", -11],
  ["expense", "MVG Monatskarte", 57.0, "transport", -33],
  ["expense", "Apotheke am Markt", 18.45, "health", -7],
  ["expense", "dm-drogerie markt", 23.8, "health", -19],
  ["expense", "Amazon EU S.a.r.l.", 39.99, "shopping", -9],
  ["expense", "Zalando SE", 89.95, "shopping", -24, erste],
  ["expense", "IKEA Deutschland", 149.0, "shopping", -41],
  ["expense", "Kino Mathäser", 24.0, "entertainment", -16],
  ["expense", "Stadtwerke München Strom", 86.0, "bills", -14],
  ["expense", "Telekom Deutschland", 39.95, "bills", -45],
  ["expense", "Kartenzahlung 4711", 9.5, "other", -6, erste],
  ["income", "Erstattung Finanzamt", 412.37, "refund", -27],
  ["income", "Rechnung 2026-11 Webdesign", 850.0, "freelance", -12],
];
for (const [type, description, amount, category, offset, accountId] of everyday) {
  await add(type, description, amount, category, offset, accountId);
}

// Recurring series; their past occurrences materialize when a list is read.
const series = [
  ["income", "Gehalt", 3950, "salary", "monthly", 1, -105],
  ["expense", "Miete Leopoldstraße", 960, "bills", "monthly", 1, -104],
  ["expense", "Netflix Standard", 13.99, "entertainment", "monthly", 1, -93],
  ["expense", "Spotify Family", 17.99, "entertainment", "monthly", 1, -89],
  ["expense", "Urban Sports Club", 59, "health", "monthly", 1, -80],
  ["expense", "Haftpflichtversicherung", 64.8, "bills", "monthly", 3, -70],
];
for (const [type, description, amount, category, frequency, interval, offset] of series) {
  await call("POST", "/api/recurring", {
    type,
    description,
    amount,
    category,
    frequency,
    interval,
    startDate: day(offset),
    accountId: main,
  });
}

// Transfers to savings: the same amount leaving one own account and arriving
// in the other on the same day.
for (const offset of [-73, -43, -13]) {
  await add("expense", "Umbuchung Sparen", 600, "other", offset, main);
  await add("income", "Umbuchung Sparen", 600, "other", offset, accounts["N26 Savings"]);
}

// A trip with its bookings.
const trip = (
  await call("POST", "/api/trips", {
    title: "Berlin Weekend",
    description: "Christmas markets and friends",
    startDate: day(-6),
    endDate: day(-3),
  })
).data;
const tripRows = [
  await add("expense", "Hotel Adlon Kempinski", 238.0, "other", -6, erste),
  await add("expense", "Curry 36", 14.6, "food", -5, erste),
  await add("expense", "BVG Tageskarte", 9.9, "transport", -5, erste),
];
const db = created.find((t) => t.description.startsWith("DB Fernverkehr"));
await call("POST", "/api/transactions/bulk", {
  action: "assignTrip",
  ids: [...tripRows.map((t) => t.id), db.id],
  value: trip.id,
});

// Rows the categorization was unsure about, so the review hint has work.
for (const description of ["Apotheke am Markt", "Kartenzahlung 4711", "Amazon EU S.a.r.l."]) {
  const row = created.find((t) => t.description === description);
  await admin
    .collection("transactions")
    .update(row.id, { category_source: "ai", category_status: "review" });
}

// Read the list once so the series materialize their bookings.
await call("GET", `/api/transactions?startDate=${day(-120)}&endDate=${day(0)}&perPage=1`);

// Link bookings to merchants (brand table and logos, no AI).
await call("POST", "/api/admin/backfill-merchants", { useAi: false });

console.log(`Seeded ${EMAIL} / ${PASSWORD}: ${created.length} bookings, ${series.length} series.`);
