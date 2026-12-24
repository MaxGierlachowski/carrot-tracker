import type { APIContext, APIRoute } from "astro";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthUser, SupportMessage } from "@/shared/types";

vi.mock("@/server/env", () => ({
  env: {
    CHATWOOT_URL: "https://chat.example.com/",
    CHATWOOT_INBOX_IDENTIFIER: "inbox-1",
    CHATWOOT_HMAC_TOKEN: "token",
  },
}));
const sentTo = vi.hoisted(() => [] as string[]);
vi.mock("./email", () => ({
  sendSupportReplyEmail: async (to: string) => void sentTo.push(`${getLanguage()} ${to}`),
}));

const { getLanguage } = await import("@/lib/i18n");
const { webhookSecret } = await import("./support");
const messages = await import("@/pages/api/support/messages");
const webhook = await import("@/pages/api/support/webhook/[secret]");

interface Conversation {
  id: number;
  status: string;
  language: string;
  messages: Array<Record<string, unknown>>;
}

/** Chatwoot's client API in memory. */
const contacts = new Map<string, Conversation[]>();
const createdWith: Array<Record<string, unknown>> = [];
let nextId = 1;
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  vi.useRealTimers();
  contacts.clear();
  createdWith.length = 0;
  sentTo.length = 0;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const path = url.replace("https://chat.example.com/public/api/v1/inboxes/inbox-1/contacts", "");
    const body = init.body ? JSON.parse(String(init.body)) : null;
    if (path === "") {
      createdWith.push(body);
      if (!contacts.has(body.source_id)) contacts.set(body.source_id, []);
      return answer({ source_id: body.source_id });
    }
    const [, contact, , id] = path.split("/");
    const conversations = contacts.get(contact!);
    if (!conversations) return answer({}, 404);
    if (!body) return answer(conversations);
    if (id) {
      conversations
        .find((c) => c.id === Number(id))!
        .messages.push({ id: nextId++, content: body.content, message_type: 0, created_at: 100 });
      return answer({});
    }
    const { language } = body.custom_attributes;
    const conversation = { id: nextId++, status: "open", language, messages: [] };
    conversations.push(conversation);
    return answer(conversation);
  });
});

let users = 0;
function newUser(): AuthUser {
  const id = `user${String(++users).padStart(11, "0")}`;
  return { id, email: `${id}@example.com`, name: null, verified: true };
}

async function call(route: APIRoute, user: AuthUser | null, body?: unknown, secret?: string) {
  const request = new Request("https://tracker.example.com/api/support", {
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
  });
  const context = { request, params: { secret }, locals: { user } } as unknown as APIContext;
  const response = (await route(context)) as Response;
  return { status: response.status, body: await response.json() };
}

const texts = (body: { data: SupportMessage[] }) => body.data.map((m) => m.text);

const reply = (user: AuthUser, extra = {}) => ({
  event: "message_created",
  message_type: "outgoing",
  private: false,
  content: "Hello!",
  conversation: {
    custom_attributes: { language: "de" },
    meta: { sender: { email: user.email } },
  },
  ...extra,
});

describe("/api/support/messages", () => {
  it("is empty before the first message and creates no contact", async () => {
    const { status, body } = await call(messages.GET, newUser());
    expect([status, body.data]).toEqual([200, []]);
    expect(contacts.size).toBe(0);
  });

  it("needs a signed-in user", async () => {
    expect((await call(messages.GET, null)).status).toBe(401);
  });

  it("keeps one conversation until support closes it, and shows both", async () => {
    const user = newUser();
    await call(messages.POST, user, { text: "Hi" });
    await call(messages.POST, user, { text: "Still there?" });
    const [conversations] = [...contacts.values()];
    expect(conversations).toHaveLength(1);

    conversations![0]!.status = "resolved";
    const { status, body } = await call(messages.POST, user, { text: "Another one" });
    expect(status).toBe(201);
    expect(conversations).toHaveLength(2);
    expect(texts(body)).toEqual(["Hi", "Still there?", "Another one"]);
  });

  it("only names a verified address, since Chatwoot joins contacts by it", async () => {
    const user = newUser();
    await call(messages.POST, user, { text: "Hi" });
    await call(messages.POST, { ...newUser(), verified: false }, { text: "Hi" });
    expect(createdWith.map((contact) => contact.email)).toEqual([user.email, undefined]);
  });

  it("marks answers from the team and keeps users apart", async () => {
    const user = newUser();
    await call(messages.POST, user, { text: "Hi" });
    [...contacts.values()][0]![0]!.messages.push({
      id: nextId++,
      content: "Hello!",
      message_type: 1,
      created_at: 200,
      sender: { name: "Max" },
    });
    const { body } = await call(messages.GET, user);
    expect(body.data.at(-1)).toMatchObject({ text: "Hello!", isFromTeam: true, author: "Max" });
    expect((await call(messages.GET, newUser())).body.data).toEqual([]);
  });

  it("rejects an empty message and too many of them", async () => {
    const user = newUser();
    expect((await call(messages.POST, user, { text: "  " })).status).toBe(400);
    for (let i = 0; i < 20; i++) await call(messages.POST, user, { text: "Hi" });
    expect((await call(messages.POST, user, { text: "Hi" })).status).toBe(429);
  });

  it("answers 502 when Chatwoot is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => answer({}, 500));
    expect((await call(messages.GET, newUser())).status).toBe(502);
  });
});

describe("/api/support/webhook", () => {
  it("does not exist without the secret", async () => {
    expect((await call(webhook.POST, null, reply(newUser()), "wrong")).status).toBe(404);
    expect(sentTo).toEqual([]);
  });

  it("emails about an answer once until it is read, in the user's language", async () => {
    vi.useFakeTimers();
    const user = newUser();
    const send = () => call(webhook.POST, null, reply(user), webhookSecret());
    await send();
    await send();
    expect(sentTo).toEqual([`de ${user.email}`]);

    await call(messages.GET, user);
    await send();
    expect(sentTo, "the chat is open").toHaveLength(1);

    vi.advanceTimersByTime(60_000);
    await send();
    expect(sentTo).toHaveLength(2);
  });

  it("finds an unverified address in the conversation", async () => {
    const conversation = {
      custom_attributes: { language: "en", email: "new@example.com" },
      meta: { sender: { email: null } },
    };
    await call(webhook.POST, null, reply(newUser(), { conversation }), webhookSecret());
    expect(sentTo).toEqual(["en new@example.com"]);
  });

  it("ignores private notes and the user's own messages", async () => {
    const user = newUser();
    await call(webhook.POST, null, reply(user, { private: true }), webhookSecret());
    await call(webhook.POST, null, reply(user, { message_type: "incoming" }), webhookSecret());
    expect(sentTo).toEqual([]);
  });
});
