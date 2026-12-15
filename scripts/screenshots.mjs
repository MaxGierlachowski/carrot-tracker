/**
 * Visual and accessibility check of every dashboard route.
 *
 * Signs in, captures each route at 1440x900 and 390x844 in light and dark into
 * screenshots/<route>-<viewport>-<theme>.png, and runs axe (WCAG 2.1 A/AA) on
 * each page, writing screenshots/axe-report.json. The signed-out pages (sign
 * in, legal, verification and invitation results) are captured without a
 * session, as public-<page>-<viewport>-<theme>.png.
 *
 *   APP_URL=http://localhost:4321 npm run screenshots
 *
 * Without E2E_EMAIL and E2E_PASSWORD it signs up a fresh user, verifies it via
 * the PocketBase superuser from .env, and seeds a few bookings so pages are not
 * empty; with them (see scripts/seed-demo.mjs) it captures the first trip's
 * detail page. Pass ROUTES=tracker,transactions to capture a subset.
 */
/* global document, localStorage -- read inside page.addInitScript callbacks, which run in the browser. */
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

import AxeBuilder from "@axe-core/playwright";
import PocketBase from "pocketbase";

// Playwright is installed globally in CI images and dev containers, not as a
// project dependency: resolve it from wherever node can find it.
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const APP = process.env.APP_URL ?? "http://localhost:4321";
const OUT = "screenshots";

const viewports = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};
const themes = ["light", "dark"];

const isoDay = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};

async function post(cookieJar, path, body) {
  const res = await fetch(`${APP}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieJar.join("; ") },
    body: JSON.stringify(body),
    redirect: "manual",
  });
  for (const raw of res.headers.getSetCookie?.() ?? []) cookieJar.push(raw.split(";")[0]);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

/** A verified user with a little data, unless credentials were given. */
async function credentials() {
  if (process.env.E2E_EMAIL && process.env.E2E_PASSWORD) {
    return { email: process.env.E2E_EMAIL, password: process.env.E2E_PASSWORD, seed: false };
  }
  const email = `screens+${Date.now()}@example.test`;
  const password = "screens-password-123";
  const signup = await post([], "/api/auth/signup", { email, password, passwordConfirm: password });
  if (signup.status !== 200) throw new Error(`signup failed: ${JSON.stringify(signup.body)}`);

  const admin = new PocketBase(process.env.POCKETBASE_URL ?? "http://127.0.0.1:8090");
  await admin
    .collection("_superusers")
    .authWithPassword(process.env.POCKETBASE_ADMIN_EMAIL, process.env.POCKETBASE_ADMIN_PASSWORD);
  const user = await admin
    .collection("users")
    .getFirstListItem(admin.filter("email = {:email}", { email }));
  await admin.collection("users").update(user.id, { verified: true });
  console.log(`created test user ${email}`);
  return { email, password, seed: true };
}

async function seed({ email, password }) {
  const jar = [];
  await post(jar, "/api/auth/login", { email, password });
  const account = await post(jar, "/api/accounts", {
    name: "N26 Main",
    iban: "DE89370400440532013000",
  });
  const accountId = account.body?.data?.id;
  const bookings = [
    ["expense", "REWE Markt Leopoldstr.", 42.9, "food", -1],
    ["expense", "Netflix Standard", 13.99, "entertainment", -2],
    ["expense", "DB Fernverkehr München Berlin", 79.9, "transport", -5],
    ["expense", "Apotheke am Markt", 18.45, "health", -7],
    ["income", "Gehalt Dezember", 3950, "salary", -14],
  ];
  for (const [type, description, amount, category, offset] of bookings) {
    await post(jar, "/api/transactions", {
      type,
      description,
      amount,
      category,
      date: isoDay(offset),
      accountId,
    });
  }
  await post(jar, "/api/recurring", {
    type: "expense",
    description: "Spotify Family",
    amount: 17.99,
    category: "entertainment",
    frequency: "monthly",
    startDate: isoDay(-60),
    accountId,
  });
  const trip = await post(jar, "/api/trips", {
    title: "Berlin Weekend",
    startDate: isoDay(-3),
    endDate: isoDay(1),
  });
  return trip.body?.data?.id;
}

/** An existing user's trip for the detail capture: the current one, else the first. */
async function tripToCapture({ email, password }) {
  const jar = [];
  await post(jar, "/api/auth/login", { email, password });
  const res = await fetch(`${APP}/api/trips`, { headers: { Cookie: jar.join("; ") } });
  const trips = (await res.json().catch(() => null))?.data ?? [];
  const today = isoDay(0);
  const current = trips.find((t) => t.startDate <= today && (t.endDate ?? today) >= today);
  return (current ?? trips[0])?.id;
}

const creds = await credentials();
const tripId = creds.seed ? await seed(creds) : await tripToCapture(creds);

const allRoutes = [
  "tracker",
  "transactions",
  "recurring",
  "statistics",
  "trips",
  ...(tripId ? [`trips/${tripId}`] : []),
  "add-expense",
  "add-income",
  "upload-statement",
  "settings",
  "settings/general",
  "settings/members",
  "settings/accounts",
  "settings/bank-sync",
  "settings/ai",
  "settings/mcp",
  "settings/admin",
];
/** Signed-out pages: [file name, path]. */
const allPublicRoutes = [
  ["public-signin", "/"],
  ["public-privacy", "/privacy"],
  ["public-terms", "/terms"],
  ["public-verify", "/auth/verify"],
  ["public-invitation-accepted", "/invitations/result?status=success&message=Welcome"],
  ["public-invitation-error", "/invitations/result?status=error&message=Invitation+expired"],
];
const only = process.env.ROUTES?.split(",").map((r) => r.trim());
const routes = only ? allRoutes.filter((r) => only.some((o) => r.startsWith(o))) : allRoutes;
const publicRoutes = only
  ? allPublicRoutes.filter(([name]) => only.some((o) => name.startsWith(o)))
  : allPublicRoutes;

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const report = [];

for (const [viewportName, viewport] of Object.entries(viewports)) {
  for (const theme of themes) {
    const context = await browser.newContext({
      viewport,
      colorScheme: theme,
      deviceScaleFactor: 1,
      isMobile: viewportName === "mobile",
      hasTouch: viewportName === "mobile",
    });
    await context.addInitScript((t) => localStorage.setItem("theme", t), theme);
    // The dev server's toolbar floats over the mobile tab bar.
    await context.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        const style = document.createElement("style");
        style.textContent = "astro-dev-toolbar { display: none !important; }";
        document.head.append(style);
      });
    });
    const page = await context.newPage();
    const consoleErrors = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    const capture = async (name, route, path) => {
      await page.goto(`${APP}${path}`, { waitUntil: "networkidle" });
      // Islands hydrate and fetch after load; give skeletons time to settle.
      await page.waitForTimeout(600);
      const file = `${OUT}/${name}-${viewportName}-${theme}.png`;
      await page.screenshot({ path: file, fullPage: true });

      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const violations = axe.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        targets: v.nodes.slice(0, 5).map((n) => n.target.join(" ")),
        count: v.nodes.length,
      }));
      report.push({ route, viewport: viewportName, theme, violations, errors: [...consoleErrors] });
      consoleErrors.length = 0;
      const summary = violations.map((v) => `${v.id}(${v.count})`).join(", ") || "no violations";
      console.log(`${file}  axe: ${summary}`);
    };

    // Signed out first, then sign in for the dashboard.
    for (const [name, path] of publicRoutes) await capture(name, path, path);

    const login = await context.request.post(`${APP}/api/auth/login`, {
      data: { email: creds.email, password: creds.password },
    });
    if (!login.ok()) throw new Error(`sign-in failed: ${login.status()} ${await login.text()}`);

    for (const route of routes) {
      const name = route.replaceAll("/", "_").replace(/_[a-z0-9]{15}$/, "_detail");
      await capture(name, route, `/dashboard/${route}`);
    }
    await context.close();
  }
}

await browser.close();
await writeFile(`${OUT}/axe-report.json`, JSON.stringify(report, null, 2));

const total = report.reduce((n, r) => n + r.violations.length, 0);
console.log(
  `\n${report.length} captures, ${total} axe rule violations. Report: ${OUT}/axe-report.json`,
);
