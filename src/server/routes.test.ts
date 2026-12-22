/**
 * Route-level integration tests: the real API handlers, called with a real
 * PocketBase client acting as each test user.
 *
 * Skipped unless POCKETBASE_URL and superuser credentials are set, so
 * `npm run ci` stays hermetic. Run with a local instance:
 *
 *   node --env-file=.env node_modules/vitest/vitest.mjs run src/server/routes.test.ts
 *
 * Every user and tracker is created here and deleted afterwards. Email is
 * mocked; nothing is sent.
 */
import type { APIContext, APIRoute } from "astro";
import PocketBase from "pocketbase";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { AuthUser } from "@/shared/types";

const URL_ = process.env.POCKETBASE_URL;
const EMAIL = process.env.POCKETBASE_ADMIN_EMAIL;
const PASSWORD = process.env.POCKETBASE_ADMIN_PASSWORD;
const live = Boolean(URL_ && EMAIL && PASSWORD);

const sent = vi.hoisted(() => [] as Array<{ to: string; token: string }>);
vi.mock("@/server/services/email", () => ({
  sendTrackerInvitationEmail: async (o: { to: string; token: string }) => {
    sent.push({ to: o.to, token: o.token });
  },
}));

interface TestUser {
  user: AuthUser;
  pb: PocketBase;
}

/** A browser session: cookies in, cookies out. */
class Jar {
  values = new Map<string, string>();
  constructor(init: Record<string, string> = {}) {
    for (const [k, v] of Object.entries(init)) this.values.set(k, v);
  }
  get(name: string) {
    const value = this.values.get(name);
    return value === undefined ? undefined : { value };
  }
  set(name: string, value: string) {
    this.values.set(name, value);
  }
  delete(name: string) {
    this.values.delete(name);
  }
  has(name: string) {
    return this.values.has(name);
  }
}

interface Call {
  as: TestUser;
  tracker?: string;
  params?: Record<string, string>;
  body?: unknown;
  form?: Record<string, string>;
  query?: Record<string, string>;
  method?: string;
}

async function call(route: APIRoute, c: Call) {
  const url = new URL(`http://test.local/api?${new URLSearchParams(c.query ?? {}).toString()}`);
  const method = c.method ?? (c.body !== undefined || c.form ? "POST" : "GET");
  let body: BodyInit | undefined;
  const headers: Record<string, string> = {};
  if (c.form) body = new URLSearchParams(c.form);
  else if (c.body !== undefined) {
    body = JSON.stringify(c.body);
    headers["Content-Type"] = "application/json";
  }
  const cookies = new Jar(c.tracker ? { current_tracker_id: c.tracker } : {});
  const ctx = {
    params: c.params ?? {},
    request: new Request(url, { method, body, headers }),
    url,
    locals: { pb: c.as.pb, user: c.as.user },
    cookies,
    redirect: (to: string, status = 302) =>
      new Response(null, { status, headers: { Location: to } }),
  } as unknown as APIContext;
  const res = await route(ctx);
  const text = await res.text();
  return {
    status: res.status,
    body: text ? (JSON.parse(text) as Record<string, unknown> & { data?: unknown }) : null,
    location: res.headers.get("Location"),
    cookies,
  };
}

describe.skipIf(!live)("API routes (live PocketBase)", () => {
  let admin: PocketBase;
  const stamp = Date.now();
  const created: { users: string[]; trackers: string[] } = { users: [], trackers: [] };
  let alice: TestUser;
  let bob: TestUser;
  let carol: TestUser;
  /** Alice owns both; Bob is a member of `shared`. */
  let shared: string;
  let other: string;

  // Routes, imported once the environment is known to be configured.
  let routes: Record<string, Record<string, APIRoute>>;

  async function makeUser(name: string): Promise<TestUser> {
    const email = `${name}+${stamp}@example.test`;
    const rec = await admin.collection("users").create({
      email,
      password: "route-test-password",
      passwordConfirm: "route-test-password",
      name,
      verified: true,
    });
    created.users.push(rec.id);
    const pb = new PocketBase(URL_);
    pb.autoCancellation(false);
    await pb.collection("users").authWithPassword(email, "route-test-password");
    return { user: { id: rec.id, email, name, verified: true }, pb };
  }

  async function makeTracker(owner: TestUser, name: string): Promise<string> {
    const t = await admin.collection("trackers").create({ name, created_by: owner.user.id });
    created.trackers.push(t.id);
    await admin
      .collection("tracker_memberships")
      .create({ tracker: t.id, user: owner.user.id, role: "owner" });
    return t.id;
  }

  async function makeTx(tracker: string, who: TestUser, extra: Record<string, unknown> = {}) {
    const rec = await admin.collection("transactions").create({
      tracker,
      user: who.user.id,
      type: "expense",
      description: "Coffee",
      amount: 3.5,
      category: "food",
      category_source: "ai",
      transaction_date: "2026-03-01",
      ...extra,
    });
    return rec.id;
  }

  beforeAll(async () => {
    admin = new PocketBase(URL_);
    admin.autoCancellation(false);
    await admin.collection("_superusers").authWithPassword(EMAIL!, PASSWORD!);

    routes = {
      tx: await import("@/pages/api/transactions/[id]"),
      bulk: await import("@/pages/api/transactions/bulk"),
      links: await import("@/pages/api/transfer-links/index"),
      trips: await import("@/pages/api/trips/index"),
      trip: await import("@/pages/api/trips/[id]"),
      tripTx: await import("@/pages/api/trips/[id]/transactions"),
      account: await import("@/pages/api/accounts/[id]"),
      invite: await import("@/pages/api/trackers/[id]/invite"),
      resend: await import("@/pages/api/invitations/[id]/resend"),
      confirm: await import("@/pages/api/invitations/confirm"),
      leave: await import("@/pages/api/trackers/[id]/leave"),
      addNew: await import("@/pages/api/statements/add-new"),
      summary: await import("@/pages/api/summary"),
      settings: await import("@/pages/api/tracker-settings"),
      deletion: await import("@/pages/api/account/deletion"),
    } as unknown as Record<string, Record<string, APIRoute>>;

    alice = await makeUser("alice");
    bob = await makeUser("bob");
    carol = await makeUser("carol");
    shared = await makeTracker(alice, "Shared");
    other = await makeTracker(alice, "Other");
    await admin
      .collection("tracker_memberships")
      .create({ tracker: shared, user: bob.user.id, role: "member" });
  });

  afterAll(async () => {
    for (const id of created.trackers) {
      await admin
        .collection("trackers")
        .delete(id)
        .catch(() => {});
    }
    for (const id of created.users) {
      await admin
        .collection("users")
        .delete(id)
        .catch(() => {});
    }
  });

  describe("tracker isolation", () => {
    it("answers 404 for a transaction of another tracker the caller also belongs to", async () => {
      const foreign = await makeTx(other, alice);
      const res = await call(routes.tx!.GET!, {
        as: alice,
        tracker: shared,
        params: { id: foreign },
      });
      expect(res.status).toBe(404);
      const own = await call(routes.tx!.GET!, {
        as: alice,
        tracker: other,
        params: { id: foreign },
      });
      expect(own.status).toBe(200);
    });

    it("refuses a transfer link with a leg in another tracker", async () => {
      const expense = await makeTx(shared, alice);
      const income = await makeTx(other, alice, { type: "income" });
      const res = await call(routes.links!.POST!, {
        as: alice,
        tracker: shared,
        body: { expenseId: expense, incomeId: income },
      });
      expect(res.status).toBe(404);
    });

    it("hides another tracker's trip and refuses foreign transactions on a trip", async () => {
      const foreignTrip = await admin
        .collection("trips")
        .create({ user: alice.user.id, tracker: other, title: "Elsewhere" });
      const res = await call(routes.trip!.GET!, {
        as: alice,
        tracker: shared,
        params: { id: foreignTrip.id },
      });
      expect(res.status).toBe(404);

      const created = await call(routes.trips!.POST!, {
        as: alice,
        tracker: shared,
        body: { title: "Vienna" },
      });
      const tripId = (created.body?.data as { id: string }).id;
      const foreignTx = await makeTx(other, alice);
      const attach = await call(routes.tripTx!.POST!, {
        as: alice,
        tracker: shared,
        params: { id: tripId },
        body: { transactionIds: [foreignTx] },
      });
      expect(attach.status).toBe(404);
    });

    it("refuses to edit an account of another tracker", async () => {
      const acc = await admin.collection("accounts").create({ tracker: other, name: "Savings" });
      const res = await call(routes.account!.PATCH!, {
        as: alice,
        tracker: shared,
        params: { id: acc.id },
        body: { name: "Renamed" },
        method: "PATCH",
      });
      expect(res.status).toBe(404);
      expect((await admin.collection("accounts").getOne(acc.id)).name).toBe("Savings");
    });

    it("shares trips with every member of the tracker", async () => {
      const res = await call(routes.trips!.GET!, { as: bob, tracker: shared });
      expect(res.status).toBe(200);
      expect((res.body?.data as Array<{ title: string }>).map((t) => t.title)).toContain("Vienna");
    });

    it("rejects a malformed query string", async () => {
      const res = await call(routes.summary!.GET!, {
        as: alice,
        tracker: shared,
        query: { startDate: "01.03.2026" },
      });
      expect(res.status).toBe(400);
    });
  });

  describe("deleting an account", () => {
    const password = "route-test-password";
    const exists = (collection: string, id: string) =>
      admin
        .collection(collection)
        .getOne(id)
        .then(
          () => true,
          () => false,
        );
    const roleOf = async (tracker: string, who: TestUser) =>
      (
        await admin
          .collection("tracker_memberships")
          .getFirstListItem(`tracker = "${tracker}" && user = "${who.user.id}"`)
      ).role;

    it("knows every relation to a user, so no shared row is lost with the account", async () => {
      const { default: schema } = await import("../../pocketbase/schema.json");
      const { handedOverRelations } = await import("./repositories/users");
      const users = schema.find((c) => c.name === "users")!.id;
      const relations = schema.flatMap((c) =>
        c.fields
          .filter((field) => "collectionId" in field && field.collectionId === users)
          .map((field) => `${c.name}.${field.name}`),
      );
      const gone = [
        "trackers.created_by",
        "tracker_memberships.user",
        "tracker_memberships.invited_by",
        "api_tokens.user",
        "bank_connections.user",
      ];
      expect([...handedOverRelations.map((r) => r.join(".")), ...gone].sort()).toEqual(
        relations.sort(),
      );
    });

    it("keeps shared trackers whole, passes on ownership and deletes the rest", async () => {
      const [owner, partner, late] = [
        await makeUser("owner"),
        await makeUser("partner"),
        await makeUser("late"),
      ];
      const home = await makeTracker(owner, "Home");
      const alone = await makeTracker(owner, "Alone");
      const joined = await makeTracker(late, "Joined");
      const left = await makeTracker(late, "Left");
      const join = (tracker: string, who: TestUser) =>
        admin
          .collection("tracker_memberships")
          .create({ tracker, user: who.user.id, role: "member" });
      await join(home, partner);
      await join(home, late);
      await join(joined, owner);

      const user = owner.user.id;
      const create = async (collection: string, data: Record<string, unknown>) =>
        (await admin.collection(collection).create(data)).id;
      const expense = await makeTx(home, owner);
      const income = await makeTx(home, owner, { type: "income" });
      const inJoined = await makeTx(joined, owner);
      const inLeft = await makeTx(left, owner);
      const inAlone = await makeTx(alone, owner);
      const partnerTx = await makeTx(home, partner);
      const link = await create("transfer_links", {
        tracker: home,
        user,
        expense,
        income,
        matched_by: "manual",
        status: "active",
      });
      const trip = await create("trips", { tracker: home, user, title: "Rome" });
      const bank = { aspsp_name: "N26", aspsp_country: "DE", status: "active" };
      const ownBank = await create("bank_connections", { ...bank, tracker: home, user });
      const partnerBank = await create("bank_connections", {
        ...bank,
        tracker: home,
        user: partner.user.id,
      });

      const preview = await call(routes.deletion!.GET!, { as: owner });
      expect(preview.body?.data).toEqual({
        deleted: ["Alone"],
        kept: [
          { name: "Home", newOwner: "partner" },
          { name: "Joined", newOwner: null },
        ],
      });

      const wrong = await call(routes.deletion!.POST!, { as: owner, body: { password: "nope" } });
      expect(wrong.status).toBe(400);
      expect(await exists("users", user)).toBe(true);

      const res = await call(routes.deletion!.POST!, {
        as: owner,
        tracker: home,
        body: { password },
      });
      expect(res.status).toBe(200);
      expect(res.cookies.has("current_tracker_id")).toBe(false);

      expect(await exists("users", user)).toBe(false);
      expect(await exists("trackers", alone)).toBe(false);
      expect(await exists("transactions", inAlone)).toBe(false);
      expect(await exists("bank_connections", ownBank)).toBe(false);
      expect(await exists("bank_connections", partnerBank)).toBe(true);
      expect(await exists("transfer_links", link)).toBe(true);
      expect(await exists("trips", trip)).toBe(true);

      const ownerOf = async (id: string) =>
        (await admin.collection("transactions").getOne(id)).user;
      expect(await ownerOf(expense)).toBe(partner.user.id);
      expect(await ownerOf(partnerTx)).toBe(partner.user.id);
      expect(await ownerOf(inJoined)).toBe(late.user.id);
      expect(await ownerOf(inLeft)).toBe(late.user.id);
      expect(await roleOf(home, partner)).toBe("owner");
      expect(await roleOf(home, late)).toBe("member");
      expect((await admin.collection("trackers").getOne(home)).created_by).toBe(partner.user.id);
    });
  });

  describe("bulk actions", () => {
    it("sets the category of a selection and marks it manual", async () => {
      const ids = [await makeTx(shared, alice), await makeTx(shared, bob)];
      const res = await call(routes.bulk!.POST!, {
        as: bob,
        tracker: shared,
        body: { ids, action: "setCategory", value: "travel" },
      });
      expect(res.status).toBe(200);
      expect(res.body?.data).toEqual({ action: "setCategory", affected: 2 });
      for (const id of ids) {
        const rec = await admin.collection("transactions").getOne(id);
        expect([rec.category, rec.category_source]).toEqual(["travel", "manual"]);
      }
    });

    it("changes nothing when one id is from another tracker", async () => {
      const mine = await makeTx(shared, alice);
      const foreign = await makeTx(other, alice);
      const res = await call(routes.bulk!.POST!, {
        as: alice,
        tracker: shared,
        body: { ids: [mine, foreign], action: "delete" },
      });
      expect(res.status).toBe(404);
      await expect(admin.collection("transactions").getOne(mine)).resolves.toBeTruthy();
    });

    it("assigns a trip, moves accounts and deletes", async () => {
      const ids = [await makeTx(shared, alice), await makeTx(shared, alice)];
      const trip = await admin
        .collection("trips")
        .create({ user: alice.user.id, tracker: shared, title: "Bulk trip" });
      const assigned = await call(routes.bulk!.POST!, {
        as: alice,
        tracker: shared,
        body: { ids, action: "assignTrip", value: trip.id },
      });
      expect(assigned.status).toBe(200);
      expect((await admin.collection("trips").getOne(trip.id)).transactions).toEqual(
        expect.arrayContaining(ids),
      );

      const foreignAccount = await admin
        .collection("accounts")
        .create({ tracker: other, name: `Foreign ${stamp}` });
      const moved = await call(routes.bulk!.POST!, {
        as: alice,
        tracker: shared,
        body: { ids, action: "setAccount", value: foreignAccount.id },
      });
      expect(moved.status).toBe(404);

      const deleted = await call(routes.bulk!.POST!, {
        as: alice,
        tracker: shared,
        body: { ids, action: "delete" },
      });
      expect(deleted.body?.data).toEqual({ action: "delete", affected: 2 });
    });

    it("validates the action", async () => {
      const res = await call(routes.bulk!.POST!, {
        as: alice,
        tracker: shared,
        body: { ids: ["x"], action: "explode" },
      });
      expect(res.status).toBe(400);
    });
  });

  describe("statement import", () => {
    it("skips rows already in the account and ignores the client's categorySource", async () => {
      const row = {
        type: "expense",
        description: "SPAR DANKT 5110",
        amount: 54.2,
        date: "2026-03-05",
        category: "food",
        categorySource: "ai",
      };
      const first = await call(routes.addNew!.POST!, {
        as: alice,
        tracker: shared,
        body: { transactions: [row, { ...row, description: "spar  dankt 5110" }] },
      });
      expect(first.body?.data).toMatchObject({ created: 2, skipped: 0 });
      const again = await call(routes.addNew!.POST!, {
        as: alice,
        tracker: shared,
        body: { transactions: [row, row, row] },
      });
      expect(again.body?.data).toMatchObject({ created: 1, skipped: 2 });

      const rows = await admin.collection("transactions").getFullList({
        filter: admin.filter("tracker = {:t} && description = {:d}", {
          t: shared,
          d: "SPAR DANKT 5110",
        }),
      });
      expect(rows.every((r) => r.category_source !== "ai")).toBe(true);
    });
  });

  describe("invitations", () => {
    let invitationId: string;

    it("invites, then throttles an immediate resend", async () => {
      const res = await call(routes.invite!.POST!, {
        as: alice,
        params: { id: shared },
        body: { email: carol.user.email },
      });
      expect(res.status).toBe(201);
      invitationId = (res.body?.data as { id: string }).id;
      expect(sent.at(-1)?.to).toBe(carol.user.email);

      const tooSoon = await call(routes.resend!.POST!, {
        as: alice,
        params: { id: invitationId },
        method: "POST",
      });
      expect(tooSoon.status).toBe(400);
      expect(tooSoon.body?.code).toBe("too_soon");
    });

    it("resends for the owner only, with a fresh expiry", async () => {
      const notOwner = await call(routes.resend!.POST!, {
        as: bob,
        params: { id: invitationId },
        method: "POST",
      });
      // A member cannot even see the tracker's invitations.
      expect(notOwner.status).toBe(404);

      await admin.collection("tracker_invitations").update(invitationId, {
        last_sent_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        expires_at: new Date(Date.now() + 60 * 1000).toISOString(),
      });
      const before = sent.length;
      const res = await call(routes.resend!.POST!, {
        as: alice,
        params: { id: invitationId },
        method: "POST",
      });
      expect(res.status).toBe(200);
      expect(sent.length).toBe(before + 1);
      const data = res.body?.data as { expiresAt: string; token?: string };
      expect(data.token).toBeUndefined();
      expect(Date.parse(data.expiresAt)).toBeGreaterThan(Date.now() + 6 * 24 * 3600 * 1000);
    });

    it("confirms by POST only; the emailed GET link just lands on the page", async () => {
      const token = sent.at(-1)!.token;
      const landing = await call(routes.confirm!.GET!, { as: carol, query: { token } });
      expect(landing.status).toBe(302);
      expect(landing.location).toBe(`/invitations/confirm?token=${encodeURIComponent(token)}`);
      const memberships = () =>
        admin.collection("tracker_memberships").getFullList({
          filter: admin.filter("tracker = {:t} && user = {:u}", { t: shared, u: carol.user.id }),
        });
      expect(await memberships()).toHaveLength(0);

      const wrong = await call(routes.confirm!.POST!, { as: bob, form: { token } });
      expect(wrong.location).toContain("status=wrong-email");

      const accepted = await call(routes.confirm!.POST!, { as: carol, form: { token } });
      expect(accepted.status).toBe(303);
      expect(accepted.location).toContain("status=success");
      expect(await memberships()).toHaveLength(1);
      expect(accepted.cookies.get("current_tracker_id")?.value).toBe(shared);
    });

    it("lets a member leave, but not the owner", async () => {
      const left = await call(routes.leave!.POST!, {
        as: carol,
        tracker: shared,
        params: { id: shared },
        method: "POST",
      });
      expect(left.status).toBe(200);
      expect(left.cookies.has("current_tracker_id")).toBe(false);
      const owner = await call(routes.leave!.POST!, {
        as: alice,
        params: { id: shared },
        method: "POST",
      });
      expect(owner.status).toBe(400);
      expect(owner.body?.code).toBe("owner_cannot_leave");
    });
  });
  describe("AI settings", () => {
    const record = () =>
      admin.collection("tracker_settings").getFirstListItem(`tracker = "${other}"`);
    const save = (as: TestUser, body: unknown) =>
      call(routes.settings!.PATCH!, { as, tracker: other, body, method: "PATCH" });

    it("encrypts keys at rest and only ever answers a masked hint", async () => {
      const res = await save(alice, {
        aiProvider: "jev",
        aiApiKey: "sk-litellm-secret-1111",
        jevApiKey: "jev-secret-2222",
        jevModel: "jev-1",
      });
      expect(res.status).toBe(200);
      expect(res.body?.data).toMatchObject({
        aiProvider: "jev",
        jevModel: "jev-1",
        hasApiKey: true,
        apiKeyHint: "••••1111",
        hasJevKey: true,
        jevKeyHint: "••••2222",
        active: { provider: "jev", keySource: "tracker", model: "jev-1" },
      });
      expect(JSON.stringify(res.body)).not.toMatch(/secret/);
      const rec = await record();
      expect(rec.ai_api_key).toMatch(/^enc:v1:/);
      expect(rec.jev_api_key).toMatch(/^enc:v1:/);
      expect(rec.jev_api_key).not.toContain("jev-secret");
    });

    it("keeps a stored key when the field is sent empty, clears it on request", async () => {
      await save(alice, { jevApiKey: "jev-secret-3333" });
      const kept = await save(alice, { jevApiKey: "", jevModel: "jev-2" });
      expect(kept.body?.data).toMatchObject({ hasJevKey: true, jevKeyHint: "••••3333" });
      const removed = await save(alice, { removeJevKey: true });
      expect(removed.body?.data).toMatchObject({ hasJevKey: false, jevKeyHint: null });
      expect((await record()).jev_api_key).toBe("");
    });

    it("reads a legacy clear-text key and encrypts it on the next save", async () => {
      const rec = await record();
      await admin.collection("tracker_settings").update(rec.id, { ai_api_key: "sk-legacy-4444" });
      const read = await call(routes.settings!.GET!, { as: alice, tracker: other });
      expect(read.body?.data).toMatchObject({ hasApiKey: true, apiKeyHint: "••••4444" });
      await save(alice, { aiModel: "gpt-x" });
      expect((await record()).ai_api_key).toMatch(/^enc:v1:/);
    });

    it("lets only owners change them", async () => {
      const res = await call(routes.settings!.PATCH!, {
        as: bob,
        tracker: shared,
        body: { aiProvider: "litellm", aiApiKey: "sk-bob" },
        method: "PATCH",
      });
      expect(res.status).toBe(403);
    });
  });
});
