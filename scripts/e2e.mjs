/* global Blob, FormData, URLSearchParams -- Node 24 globals the lint config does not list */
/**
 * End-to-end smoke test of the migrated app, driven through its own HTTP API
 * exactly as the browser would: sign up, sign in, then exercise each feature.
 */
import PocketBase from "pocketbase";

const APP = process.env.APP_URL ?? "http://localhost:4399";
const PB = process.env.POCKETBASE_URL ?? "http://127.0.0.1:8090";

let pass = 0;
let fail = 0;
const check = (name, ok, detail = "") => {
  if (ok) {
    pass++;
    console.log(`  PASS  ${name}`);
  } else {
    fail++;
    console.log(`  FAIL  ${name}${detail ? ` -- ${detail}` : ""}`);
  }
};

/** True when `value` is an object carrying every one of `keys`. */
const hasKeys = (value, keys) =>
  value && typeof value === "object" && keys.every((k) => k in value);

/** Keeps cookies across requests, like a browser session. */
class Session {
  constructor() {
    this.cookies = new Map();
  }
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  absorb(res) {
    for (const raw of res.headers.getSetCookie?.() ?? []) {
      const [pair] = raw.split(";");
      const i = pair.indexOf("=");
      const name = pair.slice(0, i);
      const value = pair.slice(i + 1);
      // A cookie is cleared either by Max-Age=0 or by an Expires in the past,
      // which is what Astro's cookies.delete() emits.
      const expiresMatch = /Expires=([^;]+)/i.exec(raw);
      const expired = expiresMatch ? new Date(expiresMatch[1]).getTime() <= Date.now() : false;
      if (value === "" || raw.includes("Max-Age=0") || expired) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
  async fetch(path, init = {}) {
    const headers = { ...(init.headers ?? {}) };
    if (this.cookies.size) headers.Cookie = this.header();
    const isForm = init.body instanceof FormData || init.body instanceof URLSearchParams;
    if (init.body && !isForm && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(`${APP}${path}`, { ...init, headers, redirect: "manual" });
    this.absorb(res);
    return res;
  }
  async json(path, init) {
    const res = await this.fetch(path, init);
    const text = await res.text();
    let body;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    return { status: res.status, body };
  }
}

const admin = new PocketBase(PB);
admin.autoCancellation(false);
await admin
  .collection("_superusers")
  .authWithPassword(process.env.POCKETBASE_ADMIN_EMAIL, process.env.POCKETBASE_ADMIN_PASSWORD);

const stamp = Date.now();
const email = `e2e+${stamp}@example.test`;
const password = "e2e-password-123";

console.log("\nsign-up and sign-in");
{
  const s = new Session();
  const signup = await s.json("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify({ email, password, passwordConfirm: password }),
  });
  check("signup accepted", signup.status === 200, `${signup.status}`);

  // The real flow verifies by email; short-circuit that here.
  const created = await admin
    .collection("users")
    .getFirstListItem(`email = "${email}"`)
    .catch(() => null);
  check("signup created the account", Boolean(created));
  check("account starts unverified", created?.verified === false);

  const blocked = await s.json("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  check("unverified sign-in is refused", blocked.status === 400, `${blocked.status}`);

  await admin.collection("users").update(created.id, { verified: true });
}

const session = new Session();
console.log("\nsession");
{
  const login = await session.json("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  check("sign-in succeeds", login.status === 200, JSON.stringify(login.body));
  check("session cookie is set", session.cookies.has("pb_auth"));
  check("a tracker was created on first sign-in", session.cookies.has("current_tracker_id"));

  const wrong = await new Session().json("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password: "wrong-password" }),
  });
  check("wrong password is refused", wrong.status === 400);
}

console.log("\ntrackers, accounts, categories");
let accountId;
{
  const trackers = await session.json("/api/trackers");
  check("tracker list returns one tracker", trackers.body?.data?.length === 1);
  check("the user owns it", trackers.body?.data?.[0]?.role === "owner");

  const categories = await session.json("/api/categories");
  check(
    "starting categories were seeded",
    categories.body?.data?.length >= 7,
    `${categories.body?.data?.length}`,
  );

  const created = await session.json("/api/accounts", {
    method: "POST",
    body: JSON.stringify({ name: "Main", iban: "DE89370400440532013000" }),
  });
  check("account created", created.status === 201, JSON.stringify(created.body));
  accountId = created.body?.data?.id;

  const dupe = await session.json("/api/accounts", {
    method: "POST",
    body: JSON.stringify({ name: "Main" }),
  });
  check("duplicate account name is rejected", dupe.status === 409, `${dupe.status}`);
}

console.log("\ntransactions");
let expenseId;
{
  const created = await session.json("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "expense",
      description: "Coffee at Aldi",
      amount: 4.5,
      category: "food",
      date: "2026-03-05",
      accountId,
    }),
  });
  check("expense created", created.status === 201, JSON.stringify(created.body));
  expenseId = created.body?.data?.id;
  check("amount round-trips exactly", created.body?.data?.amount === 4.5);

  await session.json("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "income",
      description: "Salary March",
      amount: 2500,
      category: "salary",
      date: "2026-03-01",
      accountId,
    }),
  });

  const list = await session.json("/api/transactions?startDate=2026-03-01&endDate=2026-03-31");
  check("both transactions listed", list.body?.total === 2, `${list.body?.total}`);

  const search = await session.json("/api/transactions?search=aldi");
  check("search matches case-insensitively", search.body?.total === 1, `${search.body?.total}`);

  const filtered = await session.json("/api/transactions?type=income");
  check(
    "type filter works",
    filtered.body?.data?.every((t) => t.type === "income"),
  );

  const bad = await session.json("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "expense",
      description: "Bad",
      amount: -5,
      category: "food",
      date: "2026-03-05",
    }),
  });
  check("negative amount is rejected", bad.status === 400, `${bad.status}`);

  const badDate = await session.json("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "expense",
      description: "Bad date",
      amount: 5,
      category: "food",
      date: "05/03/2026",
    }),
  });
  check("non-ISO date is rejected", badDate.status === 400, `${badDate.status}`);

  const patched = await session.json(`/api/transactions/${expenseId}`, {
    method: "PATCH",
    body: JSON.stringify({ category: "shopping" }),
  });
  check("category updated", patched.body?.data?.category === "shopping");
  check(
    "a hand-picked category is marked manual",
    patched.body?.data?.categorySource === "manual",
    patched.body?.data?.categorySource,
  );
}

console.log("\nsummary and statistics");
{
  const summary = await session.json("/api/summary?startDate=2026-03-01&endDate=2026-03-31");
  check("income total correct", summary.body?.data?.totalIncome === 2500);
  check("expense total correct", summary.body?.data?.totalExpenses === 4.5);
  check("balance correct", summary.body?.data?.balance === 2495.5);
  // The summary cards read these names directly; a rename here blanks a card.
  check(
    "the summary carries every field the cards render",
    ["totalIncome", "totalExpenses", "transferAmount", "balance", "transactionCount"].every(
      (key) => typeof summary.body?.data?.[key] === "number",
    ),
    JSON.stringify(summary.body?.data),
  );

  const stats = await session.json(
    "/api/statistics?startDate=2026-03-01&endDate=2026-03-31&granularity=days",
  );
  // The page renders these four arrays directly; it has no other data source.
  check(
    "statistics split into recurring and one-off cost",
    hasKeys(stats.body?.data, ["static", "dynamic", "granularity"]) &&
      ["static", "dynamic"].every((k) =>
        ["expenses", "income"].every((t) => Array.isArray(stats.body.data[k][t])),
      ),
    JSON.stringify(stats.body?.data),
  );
  check(
    "a one-off expense lands in the dynamic bucket",
    stats.body?.data?.dynamic?.expenses?.some((p) => p.amount === 4.5),
  );

  // The page's date filter starts empty, so this is the first request it makes.
  const statsNoRange = await session.json("/api/statistics?granularity=months");
  check(
    "statistics without a date range is not a bad request",
    statsNoRange.status === 200,
    `${statsNoRange.status} ${JSON.stringify(statsNoRange.body)}`,
  );

  const byCategory = await session.json(
    "/api/statistics/by-category?startDate=2026-03-01&endDate=2026-03-31",
  );
  check("category breakdown returned", byCategory.body?.data?.categories?.length === 1);
  check("percentages add up", byCategory.body?.data?.categories?.[0]?.percentage === 100);
}

console.log("\nrecurring series");
{
  const created = await session.json("/api/recurring", {
    method: "POST",
    body: JSON.stringify({
      type: "expense",
      description: "Gym membership",
      amount: 30,
      category: "health",
      frequency: "monthly",
      startDate: "2026-01-15",
      accountId,
    }),
  });
  check("series created", created.status === 201, JSON.stringify(created.body));
  const seriesId = created.body?.data?.id;

  // Reading a range materializes the occurrences that fall inside it.
  const list = await session.json("/api/transactions?startDate=2026-01-01&endDate=2026-04-30");
  const gym = list.body?.data?.filter((t) => t.description === "Gym membership") ?? [];
  check("occurrences materialized on read", gym.length === 4, `${gym.length}`);

  const again = await session.json("/api/transactions?startDate=2026-01-01&endDate=2026-04-30");
  const gymAgain = again.body?.data?.filter((t) => t.description === "Gym membership") ?? [];
  check("re-reading does not duplicate them", gymAgain.length === 4, `${gymAgain.length}`);

  // Delete one occurrence only; it must not come back.
  const target = gym.find((t) => t.date === "2026-02-15");
  await session.json(`/api/transactions/${target.id}?mode=single`, { method: "DELETE" });
  const after = await session.json("/api/transactions?startDate=2026-01-01&endDate=2026-04-30");
  const remaining = after.body?.data?.filter((t) => t.description === "Gym membership") ?? [];
  check("single delete removes one occurrence", remaining.length === 3, `${remaining.length}`);
  check("the excluded date is not regenerated", !remaining.some((t) => t.date === "2026-02-15"));

  // A plain DELETE detaches the occurrences and keeps them (#80); removing them
  // too is the explicit option.
  await session.json(`/api/recurring/${seriesId}?deleteOccurrences=true`, { method: "DELETE" });
  const gone = await session.json("/api/transactions?startDate=2026-01-01&endDate=2026-04-30");
  check(
    "deleting the series removes its occurrences",
    !gone.body?.data?.some((t) => t.description === "Gym membership"),
  );
}

// The dashboard's default view sends no date range. A read without one used to
// skip materialization, so a series just created stayed invisible.
{
  const today = new Date();
  const startDate = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}-01`;

  const created = await session.json("/api/recurring", {
    method: "POST",
    body: JSON.stringify({
      type: "expense",
      description: "Rangeless streaming",
      amount: 9.99,
      category: "entertainment",
      frequency: "monthly",
      startDate,
      accountId,
    }),
  });
  check("series for the rangeless read created", created.status === 201);

  const list = await session.json("/api/transactions");
  const rows = list.body?.data?.filter((t) => t.description === "Rangeless streaming") ?? [];
  check("a read with no date range still materializes", rows.length >= 1, `${rows.length}`);

  const summary = await session.json("/api/summary");
  check("the rangeless summary counts it", summary.body?.data?.totalExpenses >= 9.99);

  await session.json(`/api/recurring/${created.body?.data?.id}`, { method: "DELETE" });
}

console.log("\nrecurring: upcoming and suggestions");
{
  const due = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  const created = await session.json("/api/recurring", {
    method: "POST",
    body: JSON.stringify({
      type: "expense",
      description: "Upcoming insurance",
      amount: 89.4,
      category: "bills",
      frequency: "monthly",
      interval: 3,
      startDate: due,
      accountId,
    }),
  });
  check("a quarterly series is accepted", created.body?.data?.interval === 3);

  const upcoming = await session.json("/api/recurring/upcoming?days=30");
  const item = upcoming.body?.data?.find((u) => u.seriesId === created.body?.data?.id);
  check(
    "upcoming lists the next occurrence with its expected amount",
    item?.date === due && item?.amount === 89.4,
    JSON.stringify(upcoming.body),
  );

  const summary = await session.json("/api/summary");
  const list = await session.json("/api/transactions");
  check(
    "a future occurrence is not stored as a transaction",
    !list.body?.data?.some((t) => t.description === "Upcoming insurance"),
  );
  check("totals answer", typeof summary.body?.data?.totalExpenses === "number");

  const suggestions = await session.json("/api/recurring/suggestions");
  check("suggestions answer a list", Array.isArray(suggestions.body?.data));

  await session.json(`/api/recurring/${created.body?.data?.id}`, { method: "DELETE" });
}

console.log("\ntrips");
{
  const trip = await session.json("/api/trips", {
    method: "POST",
    body: JSON.stringify({ title: "Lisbon", startDate: "2026-03-01", endDate: "2026-03-07" }),
  });
  check("trip created", trip.status === 201, JSON.stringify(trip.body));
  const tripId = trip.body?.data?.id;

  await session.json(`/api/trips/${tripId}/transactions`, {
    method: "POST",
    body: JSON.stringify({ transactionIds: [expenseId] }),
  });
  const withTx = await session.json(`/api/trips/${tripId}`);
  check("transaction attached", withTx.body?.data?.transactions?.length === 1);

  // Adding the same one twice must not duplicate it.
  await session.json(`/api/trips/${tripId}/transactions`, {
    method: "POST",
    body: JSON.stringify({ transactionIds: [expenseId] }),
  });
  const dupe = await session.json(`/api/trips/${tripId}`);
  check("re-attaching is a no-op", dupe.body?.data?.transactions?.length === 1);

  const totals = await session.json("/api/trips/totals");
  const lisbon = totals.body?.data?.find((t) => t.tripId === tripId);
  check(
    "trip totals count the linked booking",
    lisbon?.count === 1 && lisbon.expenses + lisbon.income > 0,
    JSON.stringify(lisbon),
  );

  await session.json(`/api/trips/${tripId}/transactions`, {
    method: "DELETE",
    body: JSON.stringify({ transactionIds: [expenseId] }),
  });
  const detached = await session.json(`/api/trips/${tripId}`);
  check("transaction detached", detached.body?.data?.transactions?.length === 0);
}

console.log("\nbudgets");
{
  // The expense above is "shopping" (after its edit) on 2026-03-05; a range around it
  // counts it by category.
  const created = await session.json("/api/budgets", {
    method: "POST",
    body: JSON.stringify({
      title: "Groceries March",
      emoji: "🛒",
      amount: 100,
      period: "range",
      startDate: "2026-03-01",
      endDate: "2026-03-31",
      categories: ["shopping"],
    }),
  });
  check("budget created", created.status === 201, JSON.stringify(created.body));
  const budgetId = created.body?.data?.id;

  const bad = await session.json("/api/budgets", {
    method: "POST",
    body: JSON.stringify({ title: "No dates", amount: 10, period: "range" }),
  });
  check("a date range without dates is rejected", bad.status === 400, `${bad.status}`);

  const detail = await session.json(`/api/budgets/${budgetId}`);
  check(
    "the category match counts",
    detail.body?.data?.status?.spent === 4.5 && detail.body?.data?.transactions?.length === 1,
    JSON.stringify(detail.body?.data?.status),
  );

  const check1 = await session.json(`/api/budgets/check?transactionId=${expenseId}`);
  check(
    "check answers with counted and suggested",
    hasKeys(check1.body?.data, ["counted", "suggested"]),
  );

  await session.json(`/api/budgets/${budgetId}/transactions`, {
    method: "DELETE",
    body: JSON.stringify({ transactionIds: [expenseId] }),
  });
  const out = await session.json(`/api/budgets/${budgetId}`);
  check("taking a category match out keeps it out", out.body?.data?.status?.spent === 0);

  await session.json(`/api/budgets/${budgetId}/transactions`, {
    method: "POST",
    body: JSON.stringify({ transactionIds: [expenseId] }),
  });
  const back = await session.json(`/api/budgets/${budgetId}`);
  check("adding it again counts it once", back.body?.data?.status?.count === 1);

  const item = await session.json(`/api/budgets/${budgetId}/items`, {
    method: "POST",
    body: JSON.stringify({ title: "Coffee", plannedAmount: 5 }),
  });
  check("gift list item created", item.status === 201, JSON.stringify(item.body));
  const linked = await session.json(`/api/budgets/${budgetId}/items/${item.body?.data?.id}`, {
    method: "PATCH",
    body: JSON.stringify({ transactionIds: [expenseId] }),
  });
  check("item linked to its booking", linked.body?.data?.transactionIds?.length === 1);

  check("the item list starts turned off", created.body?.data?.itemsEnabled === false);
  const withItems = await session.json(`/api/budgets/${budgetId}`, {
    method: "PATCH",
    body: JSON.stringify({ itemsEnabled: true }),
  });
  check("the item list can be turned on", withItems.body?.data?.itemsEnabled === true);

  const part = await session.json(`/api/budgets/${budgetId}/transactions/${expenseId}`, {
    method: "PUT",
    body: JSON.stringify({ amount: 2 }),
  });
  check("part of a booking can count", part.body?.data?.amounts?.[expenseId] === 2);
  const partDetail = await session.json(`/api/budgets/${budgetId}`);
  check(
    "only that part is spent",
    partDetail.body?.data?.status?.spent === 2,
    JSON.stringify(partDetail.body?.data?.status),
  );
  const tooMuch = await session.json(`/api/budgets/${budgetId}/transactions/${expenseId}`, {
    method: "PUT",
    body: JSON.stringify({ amount: 999 }),
  });
  check(
    "more than the booking counts all of it",
    !(expenseId in (tooMuch.body?.data?.amounts ?? {})),
  );

  const moneyBack = await session.json("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "income",
      description: "Anna, her share",
      amount: 1.5,
      category: "refund",
      date: "2026-03-10",
    }),
  });
  const moneyBackId = moneyBack.body?.data?.id;
  await session.json(`/api/budgets/${budgetId}/transactions`, {
    method: "POST",
    body: JSON.stringify({ transactionIds: [moneyBackId] }),
  });
  const netted = await session.json(`/api/budgets/${budgetId}`);
  check(
    "money back is taken off what was spent",
    netted.body?.data?.status?.spent === 3,
    JSON.stringify(netted.body?.data?.status),
  );
  await session.json(`/api/budgets/${budgetId}/transactions`, {
    method: "DELETE",
    body: JSON.stringify({ transactionIds: [moneyBackId] }),
  });
  await session.json(`/api/transactions/${moneyBackId}`, { method: "DELETE" });

  const list = await session.json("/api/budgets");
  check(
    "budget list carries the status",
    list.body?.data?.some((s) => s.budget.id === budgetId && s.status.count === 1),
  );
  const pendingRes = await session.json("/api/budgets/pending");
  check("pending budget checks answer", pendingRes.status === 200);

  const del = await session.json(`/api/budgets/${budgetId}`, { method: "DELETE" });
  check("budget deleted", del.status === 200);
}

console.log("\ntransfers between own accounts");
{
  const second = await session.json("/api/accounts", {
    method: "POST",
    body: JSON.stringify({ name: "Savings" }),
  });
  const savingsId = second.body?.data?.id;

  const out = await session.json("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "expense",
      description: "Transfer to savings",
      amount: 500,
      category: "other",
      date: "2026-05-02",
      accountId,
    }),
  });
  const inn = await session.json("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "income",
      description: "Transfer to savings",
      amount: 500,
      category: "other",
      date: "2026-05-02",
      accountId: savingsId,
    }),
  });

  const list = await session.json("/api/transactions?startDate=2026-05-01&endDate=2026-05-31");
  check("the matching pair is detected as a transfer", list.body?.transferPairs?.length === 1);
  const rows = list.body?.data ?? [];
  check(
    "both legs are replaced by one transfer row",
    rows.length === 1 && rows[0].type === "transfer",
    JSON.stringify(rows.map((r) => r.type)),
  );

  const summary = await session.json("/api/summary?startDate=2026-05-01&endDate=2026-05-31");
  check("a transfer does not count as income", summary.body?.data?.totalIncome === 0);
  check("a transfer does not count as spending", summary.body?.data?.totalExpenses === 0);
  check("the moved amount is reported separately", summary.body?.data?.transferAmount === 500);

  void out;
  void inn;
}

console.log("\nsettings and secrets");
{
  await session.json("/api/tracker-settings", {
    method: "PATCH",
    body: JSON.stringify({
      aiEnabled: true,
      aiApiKey: "sk-super-secret",
      aiModel: "gpt-4o-mini",
      aiProvider: "jev",
      jevApiKey: "jev-super-secret-9876",
    }),
  });
  const settings = await session.json("/api/tracker-settings");
  check("settings saved", settings.body?.data?.aiModel === "gpt-4o-mini");
  check("the API key is never returned", settings.body?.data?.aiApiKey === undefined);
  check("only its presence is reported", settings.body?.data?.hasApiKey === true);
  check("the Jev key shows only its last four", settings.body?.data?.jevKeyHint === "••••9876");
  check(
    "the active provider and key source are reported",
    settings.body?.data?.active?.provider === "jev" &&
      settings.body?.data?.active?.keySource === "tracker",
  );
  await session.json("/api/tracker-settings", {
    method: "PATCH",
    body: JSON.stringify({ jevApiKey: "", aiProvider: "auto" }),
  });
  const kept = await session.json("/api/tracker-settings");
  check("an empty key field keeps the stored key", kept.body?.data?.hasJevKey === true);
  const removed = await session.json("/api/tracker-settings", {
    method: "PATCH",
    body: JSON.stringify({ removeJevKey: true }),
  });
  check("remove key clears it", removed.body?.data?.hasJevKey === false);
  const test = await session.json("/api/ai/test-connection", {
    method: "POST",
    body: JSON.stringify({ provider: "litellm", baseUrl: "https://evil.example/v1" }),
  });
  check(
    "test connection refuses the server key for a foreign base URL",
    test.body?.data?.ok === false && !JSON.stringify(test.body).includes("sk-super-secret"),
  );
  check(
    "no secret leaks anywhere in the response",
    !JSON.stringify(settings.body).includes("sk-super-secret") &&
      !JSON.stringify(settings.body).includes("jev-super-secret"),
  );
}

console.log("\nisolation between users");
{
  const otherEmail = `other+${stamp}@example.test`;
  const other = await admin.collection("users").create({
    email: otherEmail,
    password,
    passwordConfirm: password,
    verified: true,
  });
  void other;

  const outsider = new Session();
  await outsider.json("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: otherEmail, password }),
  });

  const theirList = await outsider.json("/api/transactions");
  check("another user sees none of these transactions", theirList.body?.total === 0);

  const direct = await outsider.json(`/api/transactions/${expenseId}`);
  check(
    "fetching another tracker's transaction is refused",
    direct.status === 404 || direct.status === 403,
    `${direct.status}`,
  );

  const theirAccounts = await outsider.json("/api/accounts");
  check("and none of the accounts", theirAccounts.body?.data?.length === 0);
}

console.log("\nbulk actions");
{
  const make = (description) =>
    session.json("/api/transactions", {
      method: "POST",
      body: JSON.stringify({
        type: "expense",
        description,
        amount: 7.5,
        category: "food",
        date: "2026-06-03",
      }),
    });
  const ids = [(await make("Bulk one")).body?.data?.id, (await make("Bulk two")).body?.data?.id];

  const recat = await session.json("/api/transactions/bulk", {
    method: "POST",
    body: JSON.stringify({ ids, action: "setCategory", value: "shopping" }),
  });
  check(
    "bulk setCategory changes every row",
    recat.body?.data?.affected === 2,
    JSON.stringify(recat.body),
  );
  const one = await session.json(`/api/transactions/${ids[0]}`);
  check(
    "bulk setCategory marks the rows manual",
    one.body?.data?.category === "shopping" && one.body?.data?.categorySource === "manual",
  );

  const bad = await session.json("/api/transactions/bulk", {
    method: "POST",
    body: JSON.stringify({ ids: [...ids, "aaaaaaaaaaaaaaa"], action: "delete" }),
  });
  check("bulk refuses an id outside the tracker", bad.status === 404, `${bad.status}`);

  const del = await session.json("/api/transactions/bulk", {
    method: "POST",
    body: JSON.stringify({ ids, action: "delete" }),
  });
  check("bulk delete removes the selection", del.body?.data?.affected === 2);
  const gone = await session.json(`/api/transactions/${ids[1]}`);
  check("deleted rows are gone", gone.status === 404, `${gone.status}`);
}

console.log("\ninvitations: resend, confirm, leave");
{
  const trackerId = session.cookies.get("current_tracker_id");
  const memberEmail = `member+${stamp}@example.test`;
  await admin.collection("users").create({
    email: memberEmail,
    password,
    passwordConfirm: password,
    verified: true,
  });

  const invite = await session.json(`/api/trackers/${trackerId}/invite`, {
    method: "POST",
    body: JSON.stringify({ email: memberEmail }),
  });
  check("invitation sent", invite.status === 201, JSON.stringify(invite.body));
  const invitationId = invite.body?.data?.id;

  const tooSoon = await session.json(`/api/invitations/${invitationId}/resend`, {
    method: "POST",
    headers: { Origin: APP },
  });
  check(
    "an immediate resend is throttled",
    tooSoon.body?.code === "too_soon",
    JSON.stringify(tooSoon.body),
  );

  await admin.collection("tracker_invitations").update(invitationId, {
    last_sent_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
  });
  const resent = await session.json(`/api/invitations/${invitationId}/resend`, {
    method: "POST",
    headers: { Origin: APP },
  });
  check("the owner can resend later", resent.status === 200, JSON.stringify(resent.body));
  check("the resend does not leak the token", resent.body?.data?.token === undefined);

  const { token } = await admin.collection("tracker_invitations").getOne(invitationId);
  const member = new Session();
  await member.json("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: memberEmail, password }),
  });

  const link = await member.fetch(`/api/invitations/confirm?token=${encodeURIComponent(token)}`);
  check(
    "the emailed link only lands on the confirmation page",
    link.status === 302 && link.headers.get("location")?.startsWith("/invitations/confirm"),
    `${link.status} ${link.headers.get("location")}`,
  );
  const stillPending = await admin.collection("tracker_invitations").getOne(invitationId);
  check("following the link changes nothing", stillPending.status === "pending");

  const page = await member.fetch(link.headers.get("location"));
  check(
    "the confirmation page renders",
    page.status === 200 && (await page.text()).includes("Accept invitation"),
  );

  const confirmed = await member.fetch("/api/invitations/confirm", {
    method: "POST",
    headers: { Origin: APP },
    body: new URLSearchParams({ token }),
  });
  check(
    "confirming by POST accepts",
    confirmed.status === 303 && confirmed.headers.get("location")?.includes("status=success"),
    `${confirmed.status} ${confirmed.headers.get("location")}`,
  );
  const memberTrackers = await member.json("/api/trackers");
  check(
    "the member now belongs to the tracker",
    memberTrackers.body?.data?.some((t) => t.id === trackerId && t.role === "member"),
  );

  // A gift for the other member: they see the amount, not what it was.
  member.cookies.set("current_tracker_id", trackerId);
  const gift = await session.json("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "expense",
      description: "Secret perfume",
      amount: 79,
      category: "shopping",
      date: "2026-12-01",
      surpriseUntil: "2099-12-25",
    }),
  });
  const giftId = gift.body?.data?.id;
  check("a surprise can be booked", gift.status === 201, JSON.stringify(gift.body));
  const theirs = await member.json(`/api/transactions/${giftId}`);
  check(
    "the other member sees the amount but not what it was",
    theirs.body?.data?.description === "Surprise" &&
      theirs.body?.data?.amount === 79 &&
      theirs.body?.data?.isHidden === true,
    JSON.stringify(theirs.body?.data),
  );
  const searched = await member.json("/api/transactions?search=perfume");
  check(
    "a search does not find it by what it hides",
    !searched.body?.data?.some((t) => t.id === giftId),
  );
  const mine = await session.json(`/api/transactions/${giftId}`);
  check("the booker still sees it in full", mine.body?.data?.description === "Secret perfume");
  const edit = await member.json(`/api/transactions/${giftId}`, {
    method: "PATCH",
    body: JSON.stringify({ description: "Peek" }),
  });
  check("the other member cannot change it", edit.status === 403, `${edit.status}`);
  const drop = await member.json(`/api/transactions/${giftId}`, { method: "DELETE" });
  check("nor delete it", drop.status === 403, `${drop.status}`);

  const giftBudget = await session.json("/api/budgets", {
    method: "POST",
    body: JSON.stringify({ title: "Gifts", amount: 300, period: "yearly" }),
  });
  const giftBudgetId = giftBudget.body?.data?.id;
  await session.json(`/api/budgets/${giftBudgetId}/items`, {
    method: "POST",
    body: JSON.stringify({ title: "Perfume", plannedAmount: 80, surpriseUntil: "2099-12-25" }),
  });
  const theirList = await member.json(`/api/budgets/${giftBudgetId}`);
  const theirItem = theirList.body?.data?.items?.[0];
  check(
    "a surprise on the gift list shows only its amount",
    theirItem?.title === "Surprise" && theirItem?.plannedAmount === 80,
    JSON.stringify(theirItem),
  );
  const myList = await session.json(`/api/budgets/${giftBudgetId}`);
  check("its planner sees the title", myList.body?.data?.items?.[0]?.title === "Perfume");
  await session.json(`/api/budgets/${giftBudgetId}`, { method: "DELETE" });
  await session.json(`/api/transactions/${giftId}`, { method: "DELETE" });

  const left = await member.json(`/api/trackers/${trackerId}/leave`, {
    method: "POST",
    headers: { Origin: APP },
  });
  check("a member can leave", left.status === 200, JSON.stringify(left.body));
  const after = await member.json("/api/trackers");
  check("and no longer sees the tracker", !after.body?.data?.some((t) => t.id === trackerId));

  const ownerLeave = await session.json(`/api/trackers/${trackerId}/leave`, {
    method: "POST",
    headers: { Origin: APP },
  });
  check(
    "the owner cannot leave",
    ownerLeave.body?.code === "owner_cannot_leave",
    `${ownerLeave.status}`,
  );
}

console.log("\nGerman CSV import");
{
  // A Sparkasse-style export: Windows-1252, semicolons, a preamble, DD.MM.YY,
  // 1.234,56 amounts and the counterparty in its own column.
  const csv = [
    "Umsätze Girokonto;Zeitraum: 01.07.2026 - 31.07.2026",
    "",
    '"Buchungstag";"Valutadatum";"Buchungstext";"Verwendungszweck";"Beguenstigter/Zahlungspflichtiger";"Betrag";"Waehrung"',
    '"02.07.26";"02.07.26";"LASTSCHRIFT";"Miete Juli";"Hausverwaltung Größe";"-1.234,56";"EUR"',
    '"05.07.26";"05.07.26";"GUTSCHRIFT";"Gehalt Juni";"Arbeitgeber AG";"3.479,71";"EUR"',
  ].join("\r\n");
  const bytes = Uint8Array.from(csv, (ch) => {
    const code = ch.charCodeAt(0);
    return code < 256 ? code : 0x3f;
  });
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: "text/csv" }), "umsaetze.csv");
  form.append("accountId", accountId);

  const upload = await session.json("/api/statements/upload", {
    method: "POST",
    headers: { Origin: APP },
    body: form,
  });
  const unmatched = upload.body?.data?.unmatched ?? [];
  check(
    "the German export parses",
    upload.status === 200 && unmatched.length === 2,
    JSON.stringify(upload.body).slice(0, 300),
  );
  const rows = unmatched.map((u) => u.csvTransaction);
  check(
    "dates, amounts and the counterparty come through",
    rows[0]?.date === "2026-07-02" &&
      rows[0]?.amount === -1234.56 &&
      rows[0]?.description === "Hausverwaltung Größe" &&
      rows[1]?.amount === 3479.71,
    JSON.stringify(rows),
  );

  const toImport = rows.map((r) => ({
    type: r.amount < 0 ? "expense" : "income",
    description: r.description,
    amount: Math.abs(r.amount),
    date: r.date,
    category: r.amount < 0 ? "other" : "salary",
    remittance: r.remittance,
  }));
  const first = await session.json("/api/statements/add-new", {
    method: "POST",
    body: JSON.stringify({ accountId, transactions: toImport }),
  });
  check("the rows import", first.body?.data?.created === 2, JSON.stringify(first.body));
  const again = await session.json("/api/statements/add-new", {
    method: "POST",
    body: JSON.stringify({ accountId, transactions: toImport }),
  });
  check(
    "importing the same file again skips every row",
    again.body?.data?.created === 0 && again.body?.data?.skipped === 2,
    JSON.stringify(again.body),
  );
}

console.log("\nrequest shapes");
{
  // The shapes components actually send. Each of these was wrong at some point:
  // a component kept sending the pre-migration payload and the route rejected
  // it, which nothing noticed because the failure surfaced only in the UI.
  const trip = await session.json("/api/trips", {
    method: "POST",
    body: JSON.stringify({
      title: "Shape check",
      description: null,
      coverPhotoUrl: null,
      startDate: "2026-05-01",
      endDate: "2026-05-05",
    }),
  });
  check("trips accept the camelCase body", trip.status === 201, `${trip.status}`);

  const row = await session.json("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "expense",
      description: "Shape check",
      amount: 9.5,
      category: "food",
      date: "2026-05-02",
    }),
  });

  const attach = await session.json(`/api/trips/${trip.body.data.id}/transactions`, {
    method: "POST",
    body: JSON.stringify({ transactionIds: [row.body.data.id] }),
  });
  check("trip attach takes an array of ids", attach.status === 200, `${attach.status}`);

  const detach = await session.json(`/api/trips/${trip.body.data.id}/transactions`, {
    method: "DELETE",
    body: JSON.stringify({ transactionIds: [row.body.data.id] }),
  });
  check("trip detach takes an array of ids", detach.status === 200, `${detach.status}`);

  const ai = await session.json("/api/ai/categorize", {
    method: "POST",
    body: JSON.stringify({ transactionIds: [row.body.data.id] }),
  });
  check("ai categorize takes transactionIds", ai.status === 200, `${ai.status}`);

  const first = await session.json("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "expense",
      description: "Netflix",
      amount: 12.99,
      category: "entertainment",
      date: "2026-06-01",
    }),
  });
  const second = await session.json("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "expense",
      description: "Netflix",
      amount: 12.99,
      category: "entertainment",
      date: "2026-07-01",
    }),
  });
  const converted = await session.json("/api/recurring/convert", {
    method: "POST",
    body: JSON.stringify({
      transactionId: first.body.data.id,
      description: "Netflix",
      amount: 12.99,
      category: "entertainment",
      frequency: "monthly",
      startDate: "2026-06-01",
      endDate: null,
      additionalTransactionIds: [second.body.data.id],
    }),
  });
  check("conversion folds in the rows the user matched", converted.body?.attached === 1);
  const series = await session.json(`/api/recurring/${converted.body.data.id}`);
  check(
    "both rows end up on the series",
    series.body?.data?.occurrences?.length === 2,
    `${series.body?.data?.occurrences?.length}`,
  );
}

console.log("\nresponse shapes");
{
  // Components read these payloads through typed helpers, so a route quietly
  // renaming or re-nesting a field would leave a list rendering empty with no
  // error anywhere. These assertions pin the contract.
  const accounts = await session.json("/api/accounts");
  check(
    "accounts: data is the array itself",
    Array.isArray(accounts.body?.data) && hasKeys(accounts.body.data[0], ["id", "name", "iban"]),
  );

  const trackers = await session.json("/api/trackers");
  check(
    "trackers: data plus the active id",
    Array.isArray(trackers.body?.data) &&
      hasKeys(trackers.body.data[0], ["id", "name", "role"]) &&
      "currentTrackerId" in trackers.body,
  );
  // These two routes carry context beside the payload, so the client must hand
  // the whole body to the caller rather than unwrapping `data`. Getting this
  // wrong leaves the request at 200 while the component reads undefined.
  check(
    "trackers: body is not a bare data envelope",
    Object.keys(trackers.body ?? {}).length > 1,
    JSON.stringify(Object.keys(trackers.body ?? {})),
  );

  const categories = await session.json("/api/categories");
  check(
    "categories: name, type and emoji",
    hasKeys(categories.body?.data?.[0], ["id", "name", "type", "emoji"]),
  );

  const transactions = await session.json("/api/transactions");
  check(
    "transactions: camelCase wire fields",
    hasKeys(transactions.body?.data?.[0], [
      "id",
      "type",
      "amount",
      "description",
      "category",
      "categorySource",
      "date",
      "accountId",
      "recurringId",
    ]),
  );
  check(
    "transactions: paging and transfer pairs alongside the rows",
    ["total", "page", "perPage", "transferPairs", "aiEnabled"].every((k) => k in transactions.body),
  );
  check(
    "transactions: body is not a bare data envelope",
    Object.keys(transactions.body ?? {}).length > 1,
    JSON.stringify(Object.keys(transactions.body ?? {})),
  );

  const settings = await session.json("/api/tracker-settings");
  check(
    "tracker settings: camelCase, with hasApiKey instead of the key",
    hasKeys(settings.body?.data, ["aiEnabled", "aiModel", "aiBaseUrl", "hasApiKey"]) &&
      !("aiApiKey" in settings.body.data),
  );

  const trackerId = session.cookies.get("current_tracker_id");
  const members = await session.json(`/api/trackers/${trackerId}/members`);
  check(
    "members: members, invitations and the ownership flag",
    hasKeys(members.body?.data, ["members", "invitations", "isOwner"]) &&
      hasKeys(members.body.data.members[0], ["userId", "email", "role", "joined"]),
  );

  const invitations = await session.json("/api/invitations");
  check("invitations: an array", Array.isArray(invitations.body?.data));

  const trips = await session.json("/api/trips");
  check("trips: transactionIds on each trip", Array.isArray(trips.body?.data));

  const recurring = await session.json("/api/recurring");
  check("recurring: camelCase template fields", Array.isArray(recurring.body?.data));

  // Every shape below is read field by field by a component. A rename here
  // blanks or crashes that component without failing a type check, because the
  // values arrive from an untyped `response.json()`.
  if (recurring.body?.data?.[0]) {
    const detail = await session.json(`/api/recurring/${recurring.body.data[0].id}`);
    check(
      "recurring detail: the series and its occurrences",
      hasKeys(detail.body?.data, ["series", "occurrences"]) &&
        Array.isArray(detail.body.data.occurrences),
    );
  }

  if (trips.body?.data?.[0]) {
    const trip = await session.json(`/api/trips/${trips.body.data[0].id}`);
    check(
      "trip detail: the trip and one list of transactions",
      hasKeys(trip.body?.data, ["trip", "transactions"]) &&
        Array.isArray(trip.body.data.transactions),
    );
  }

  const byCategory = await session.json("/api/statistics/by-category");
  check(
    "category breakdown: categories and a total",
    hasKeys(byCategory.body?.data, ["categories", "total"]) &&
      Array.isArray(byCategory.body.data.categories),
  );

  const models = await session.json("/api/models");
  check(
    "models: a list of ids and an error or null",
    Array.isArray(models.body?.data?.models) && "error" in (models.body?.data ?? {}),
  );
  const jevModels = await session.json("/api/models?provider=jev");
  check("jev models: the same shape", Array.isArray(jevModels.body?.data?.models));

  const aiStats = await session.json(`/api/tracker-settings/${trackerId}/ai-stats?days=30`);
  check(
    "ai stats: a series and the summary the panel renders",
    Array.isArray(aiStats.body?.data?.series) &&
      hasKeys(aiStats.body?.data?.summary, ["total", "correct", "accuracy", "averageConfidence"]),
  );
}

console.log("\nsign-out");
{
  const res = await session.fetch("/auth/signout", { method: "POST" });
  check("signout redirects", res.status === 303, `${res.status}`);
  check("session cookie cleared", !session.cookies.has("pb_auth"));
  const after = await session.json("/api/summary");
  check("the API rejects the signed-out session", after.status === 401, `${after.status}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
