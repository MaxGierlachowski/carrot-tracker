/**
 * Seeds a demo user with realistic German data: three accounts, about three
 * months of bookings, recurring series (rent, subscriptions, salary), a few
 * payments that look recurring but are not a series yet, and three trips.
 *
 *   APP_URL=http://localhost:4321 node --env-file=.env scripts/seed-demo.mjs
 *
 * Goes through the app's own API, like the browser. Prints the credentials;
 * pass them to `npm run screenshots` as E2E_EMAIL and E2E_PASSWORD.
 */
import PocketBase from "pocketbase";

const APP = process.env.APP_URL ?? "http://localhost:4321";
const email = process.env.SEED_EMAIL ?? `demo+${Date.now()}@example.test`;
const password = process.env.SEED_PASSWORD ?? "demo-password-123";

const jar = new Map();

async function call(path, body, method = body ? "POST" : "GET") {
  const res = await fetch(`${APP}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  for (const raw of res.headers.getSetCookie?.() ?? []) {
    const [pair] = raw.split(";");
    const i = pair.indexOf("=");
    jar.set(pair.slice(0, i), pair.slice(i + 1));
  }
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} ${res.status}: ${text}`);
  return json?.data ?? json;
}

/** `YYYY-MM-DD`, `offset` days from today. */
const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};

/** The `dom`th of the month `monthsBack` months ago. */
const monthDay = (monthsBack, dom) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - monthsBack);
  d.setDate(dom);
  return d.toISOString().slice(0, 10);
};

// A tiny deterministic PRNG, so every run seeds the same history.
let state = 42;
const rand = () => {
  state = (state * 1103515245 + 12345) % 2 ** 31;
  return state / 2 ** 31;
};
const pick = (list) => list[Math.floor(rand() * list.length)];
const between = (min, max) => Math.round((min + rand() * (max - min)) * 100) / 100;

// ------------------------------------------------------------------ user
await call("/api/auth/signup", { email, password, passwordConfirm: password });
const admin = new PocketBase(process.env.POCKETBASE_URL ?? "http://127.0.0.1:8090");
await admin
  .collection("_superusers")
  .authWithPassword(process.env.POCKETBASE_ADMIN_EMAIL, process.env.POCKETBASE_ADMIN_PASSWORD);
const user = await admin
  .collection("users")
  .getFirstListItem(admin.filter("email = {:email}", { email }));
await admin.collection("users").update(user.id, { verified: true, name: "Max" });
await call("/api/auth/login", { email, password });

// -------------------------------------------------------------- accounts
const main = await call("/api/accounts", { name: "N26 Main", iban: "DE89370400440532013000" });
const savings = await call("/api/accounts", {
  name: "N26 Savings",
  iban: "DE89370400440532013001",
});
const visa = await call("/api/accounts", { name: "DKB Visa", iban: null });

// --------------------------------------------------------------- series
const series = [
  ["expense", "Miete Leopoldstraße", 960, "bills", 1, main.id, null],
  ["expense", "Netflix", 15.99, "entertainment", 13, main.id, null],
  ["expense", "Spotify Family", 17.99, "entertainment", 16, main.id, "2027-03-16"],
  ["expense", "Stadtwerke München Strom", 84, "bills", 5, main.id, null],
  ["expense", "Vodafone Handyvertrag", 24.99, "bills", 20, main.id, null],
  ["expense", "Fitnessstudio FitX", 29.9, "health", 3, visa.id, null],
  ["income", "Gehalt Muster GmbH", 3950, "salary", 1, main.id, null],
  ["income", "Kindergeld", 255, "other", 10, main.id, null],
];
for (const [type, description, amount, category, dom, accountId, endDate] of series) {
  await call("/api/recurring", {
    type,
    description,
    amount,
    category,
    frequency: "monthly",
    startDate: monthDay(3, dom),
    endDate,
    accountId,
    anchorDay: dom,
  });
}

// ------------------------------------------------------------- bookings
const flexible = [
  ["REWE Markt Leopoldstr.", "food", 18, 74],
  ["EDEKA Hofmann", "food", 12, 58],
  ["Lidl sagt Danke", "food", 9, 46],
  ["dm Drogerie Markt", "health", 6, 32],
  ["Aral Tankstelle", "transport", 45, 78],
  ["MVG Isarcard", "transport", 4, 12],
  ["Amazon Marketplace", "shopping", 14, 89],
  ["Lieferando", "food", 19, 42],
  ["Café Frischhut", "food", 6, 18],
  ["Apotheke am Markt", "health", 8, 36],
  ["Hugendubel", "shopping", 12, 35],
  ["Kino Mathäser", "entertainment", 11, 28],
];
const created = [];
for (let offset = -95; offset <= -1; offset++) {
  // About one booking every day and a half.
  if (rand() < 0.35) continue;
  const [description, category, min, max] = pick(flexible);
  const tx = await call("/api/transactions", {
    type: "expense",
    description,
    amount: between(min, max),
    category,
    date: day(offset),
    accountId: rand() < 0.75 ? main.id : visa.id,
  });
  created.push(tx);
}

// Looks recurring, is not a series yet: shows up as a suggestion.
for (const monthsBack of [3, 2, 1, 0]) {
  const date = monthDay(monthsBack, 8);
  if (date >= day(0)) continue;
  await call("/api/transactions", {
    type: "expense",
    description: "Audible GmbH",
    amount: 9.95,
    category: "entertainment",
    date,
    accountId: visa.id,
  });
  await call("/api/transactions", {
    type: "expense",
    description: "Urban Sports Club",
    amount: 49,
    category: "health",
    date: monthDay(monthsBack, 2),
    accountId: main.id,
  });
}

await call("/api/transactions", {
  type: "expense",
  description: "Übertrag Sparkonto",
  amount: 600,
  category: "other",
  date: day(-12),
  accountId: main.id,
});
await call("/api/transactions", {
  type: "income",
  description: "Übertrag Sparkonto",
  amount: 600,
  category: "other",
  date: day(-12),
  accountId: savings.id,
});

// ----------------------------------------------------------------- trips
async function trip(title, description, startOffset, endOffset, cover, bookings) {
  const t = await call("/api/trips", {
    title,
    description,
    startDate: day(startOffset),
    endDate: day(endOffset),
    coverPhotoUrl: cover,
  });
  const ids = [];
  for (const [type, desc, amount, category, offset] of bookings) {
    const tx = await call("/api/transactions", {
      type,
      description: desc,
      amount,
      category,
      date: day(offset),
      accountId: main.id,
    });
    ids.push(tx.id);
  }
  if (ids.length) await call(`/api/trips/${t.id}/transactions`, { transactionIds: ids });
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

console.log(`Seeded ${created.length} flexible bookings, ${series.length} series, 3 trips.`);
console.log(`E2E_EMAIL=${email}`);
console.log(`E2E_PASSWORD=${password}`);
console.log(`Berlin trip: /dashboard/trips/${berlin.id}`);
