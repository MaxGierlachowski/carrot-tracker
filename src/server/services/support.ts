/**
 * Support chat through an API inbox of a self-hosted Chatwoot. Browsers and
 * the app never talk to Chatwoot: this proxies its client API for the signed-in
 * user, and turns answers (Chatwoot's webhook) into a short email.
 */
import { createHmac } from "node:crypto";

import type { output } from "zod";

import { getLanguage, isLanguage, parseAcceptLanguage } from "@/lib/i18n";
import type { supportWebhookBody } from "@/shared/schemas";
import type { AuthUser, SupportMessage } from "@/shared/types";

import { env } from "../env";
import { HttpError } from "../http";
import { inLanguage } from "../language";
import { sendSupportReplyEmail } from "./email";

const { CHATWOOT_URL, CHATWOOT_INBOX_IDENTIFIER, CHATWOOT_HMAC_TOKEN } = env;

export const isSupportConfigured = Boolean(
  CHATWOOT_URL && CHATWOOT_INBOX_IDENTIFIER && CHATWOOT_HMAC_TOKEN,
);

const sign = (value: string) =>
  createHmac("sha256", CHATWOOT_HMAC_TOKEN ?? "")
    .update(value)
    .digest("hex");

/** Last path segment of the webhook URL. Derived, so it needs no variable of its own. */
export const webhookSecret = () => sign("webhook");

/** Chatwoot hands a conversation to anyone who knows this id, so it must not be guessable. */
const contactId = (user: AuthUser) => sign(`contact:${user.id}`);

interface ChatwootMessage {
  id: number;
  content: string | null;
  /** 0 is from the user, 1 from the team. */
  message_type: number;
  created_at: number;
  sender?: { name?: string; available_name?: string };
}

interface ChatwootConversation {
  id: number;
  status: string;
  messages: ChatwootMessage[];
}

/** Calls Chatwoot's client API; null when the contact does not exist yet. */
async function chatwoot<T>(path: string, body?: unknown): Promise<T | null> {
  if (!isSupportConfigured) {
    throw new HttpError(503, "The support chat is not set up on this server.");
  }
  const base = `${CHATWOOT_URL!.replace(/\/$/, "")}/public/api/v1/inboxes/${CHATWOOT_INBOX_IDENTIFIER}`;
  let response: Response | undefined;
  try {
    response = await fetch(`${base}/contacts${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 404 && !body) return null;
    if (response.ok) return (await response.json()) as T;
  } catch (err) {
    console.error("[support] Chatwoot is not reachable:", err);
  }
  if (response) console.error(`[support] Chatwoot answered ${response.status}`);
  throw new HttpError(502, "Support is not reachable right now. Please try again later.");
}

async function conversationsOf(user: AuthUser): Promise<ChatwootConversation[]> {
  return (await chatwoot<ChatwootConversation[]>(`/${contactId(user)}/conversations`)) ?? [];
}

// Per process, which is enough for a single container.
const lastRead = new Map<string, number>();
const notified = new Set<string>();
/** The open chat asks every few seconds; this long after, the user has left it. */
const readingMs = 30_000;

/** Every message with the team, oldest first. */
export async function listMessages(user: AuthUser): Promise<SupportMessage[]> {
  const conversations = await conversationsOf(user);
  const email = user.email.toLowerCase();
  lastRead.set(email, Date.now());
  notified.delete(email);
  return conversations
    .flatMap((conversation) => conversation.messages)
    .filter((m) => m.content && (m.message_type === 0 || m.message_type === 1))
    .sort((a, b) => a.id - b.id)
    .map((m) => ({
      id: m.id,
      text: m.content!,
      isFromTeam: m.message_type === 1,
      author: m.message_type === 1 ? (m.sender?.available_name ?? m.sender?.name ?? null) : null,
      sentAt: new Date(m.created_at * 1000).toISOString(),
    }));
}

const windowMs = 10 * 60_000;
const maxPerWindow = 20;
const sentAt = new Map<string, number[]>();

function limitSending(userId: string, now = Date.now()): void {
  const recent = (sentAt.get(userId) ?? []).filter((time) => now - time < windowMs);
  if (recent.length >= maxPerWindow) {
    throw new HttpError(429, "Too many messages. Please wait a few minutes.", "rate_limited");
  }
  sentAt.set(userId, [...recent, now]);
}

/** Adds to the open conversation, or starts a new one after the last was closed. */
export async function sendMessage(user: AuthUser, text: string): Promise<SupportMessage[]> {
  limitSending(user.id);
  const contact = contactId(user);
  // Answers with the existing contact when there is one.
  await chatwoot("", {
    source_id: contact,
    identifier: user.id,
    identifier_hash: sign(user.id),
    name: user.name || user.email,
    email: user.email,
  });
  const open = (await conversationsOf(user)).findLast((c) => c.status !== "resolved");
  const conversation =
    open ??
    (await chatwoot<ChatwootConversation>(`/${contact}/conversations`, {
      custom_attributes: { language: getLanguage() },
    }));
  await chatwoot(`/${contact}/conversations/${conversation!.id}/messages`, { content: text });
  return listMessages(user);
}

/** Emails the user about an answer: once until they read it, and not while they are reading. */
export async function notifyReply(event: output<typeof supportWebhookBody>): Promise<void> {
  if (event.event !== "message_created" || event.message_type !== "outgoing" || event.private) {
    return;
  }
  const email = event.conversation?.meta.sender.email?.toLowerCase();
  if (!email || notified.has(email)) return;
  if (Date.now() - (lastRead.get(email) ?? 0) < readingMs) return;

  notified.add(email);
  const chosen = event.conversation?.custom_attributes?.language;
  try {
    await inLanguage(isLanguage(chosen) ? chosen : parseAcceptLanguage(null), () =>
      sendSupportReplyEmail(email),
    );
  } catch (err) {
    notified.delete(email);
    throw err;
  }
}
