/**
 * Creates a verified demo user with a little data, for screenshots and manual
 * checks against a running dev server.
 *
 *   APP_URL=http://localhost:4321 SEED_EMAIL=demo@example.test node --env-file=.env scripts/seed-demo.mjs
 *
 * Signs up (or reuses) SEED_EMAIL with SEED_PASSWORD, verifies it through the
 * PocketBase superuser, and adds an account, bookings, a series, a trip and a
 * pending invitation. Prints the credentials.
 */
import PocketBase from "pocketbase";

const APP = process.env.APP_URL ?? "http://localhost:4321";
const email = process.env.SEED_EMAIL ?? `demo+${Date.now()}@example.test`;
const password = process.env.SEED_PASSWORD ?? "demo-password-123";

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
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const isoDay = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};

await call("POST", "/api/auth/signup", { email, password, passwordConfirm: password });
const admin = new PocketBase(process.env.POCKETBASE_URL ?? "http://127.0.0.1:8090");
await admin
  .collection("_superusers")
  .authWithPassword(process.env.POCKETBASE_ADMIN_EMAIL, process.env.POCKETBASE_ADMIN_PASSWORD);
const user = await admin
  .collection("users")
  .getFirstListItem(admin.filter("email = {:email}", { email }));
await admin.collection("users").update(user.id, { verified: true, name: "Max" });

const login = await call("POST", "/api/auth/login", { email, password });
if (login.status !== 200) throw new Error(`login failed: ${JSON.stringify(login.body)}`);

const accounts = await call("GET", "/api/accounts");
let accountId = accounts.body?.data?.find((a) => a.name === "N26 Main")?.id;
if (!accountId) {
  const created = await call("POST", "/api/accounts", {
    name: "N26 Main",
    iban: "DE89370400440532013000",
  });
  accountId = created.body?.data?.id;

  const bookings = [
    ["expense", "REWE Markt Leopoldstr.", 31.4, "food", -3],
    ["expense", "Netflix Standard", 13.99, "entertainment", -6],
    ["expense", "DB Fernverkehr München Berlin", 79.9, "transport", -9],
    ["expense", "Apotheke am Markt", 18.45, "health", -12],
    ["expense", "Lidl sagt Danke", 23.5, "food", -20],
    ["income", "Gehalt Dezember", 3950, "salary", -14],
  ];
  for (const [type, description, amount, category, offset] of bookings) {
    await call("POST", "/api/transactions", {
      type,
      description,
      amount,
      category,
      date: isoDay(offset),
      accountId,
    });
  }
  await call("POST", "/api/recurring", {
    type: "expense",
    description: "Spotify AB",
    amount: 17.99,
    category: "entertainment",
    frequency: "monthly",
    startDate: isoDay(-62),
    accountId,
  });
  await call("POST", "/api/trips", {
    title: "Berlin Weekend",
    startDate: isoDay(-3),
    endDate: isoDay(1),
  });
  const trackers = await call("GET", "/api/trackers");
  const trackerId = trackers.body?.currentTrackerId;
  if (trackerId) {
    await call("POST", `/api/trackers/${trackerId}/invite`, { email: "lena@example.com" });
  }
}

console.log(JSON.stringify({ email, password, accountId }));
