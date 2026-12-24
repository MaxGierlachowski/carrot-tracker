/**
 * Support chat through an API inbox of a self-hosted Chatwoot. Browsers and
 * the app never talk to Chatwoot: this proxies its client API for the signed-in
 * user, and turns answers (Chatwoot's webhook) into a short email.
 */
import { ChatwootError, createSupport, readReply, UnknownContact } from "@mxgi/app-kit/server";

import { getLanguage, isLanguage, parseAcceptLanguage } from "@/lib/i18n";
import type { AuthUser, SupportMessage } from "@/shared/types";

import { env } from "../env";
import { HttpError } from "../http";
import { inLanguage } from "../language";
import { sendSupportReplyEmail } from "./email";

const support = createSupport({
  url: env.CHATWOOT_URL,
  inbox: env.CHATWOOT_INBOX_IDENTIFIER,
  hmacToken: env.CHATWOOT_HMAC_TOKEN,
});

export const isSupportConfigured = support !== null;

function configured() {
  if (!support) throw new HttpError(503, "The support chat is not set up on this server.");
  return support;
}

/** Last path segment of the webhook URL. Derived, so it needs no variable of its own. */
export const webhookSecret = () => support?.sign("webhook");

/** Chatwoot hands a conversation to anyone who knows this id, so it must not be guessable. */
const contactId = (user: AuthUser) => configured().sign(`contact:${user.id}`);

/** Turns any trouble with Chatwoot into one answer for the user. */
async function reachable<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (err) {
    if (!(err instanceof ChatwootError)) throw err;
    console.error("[support]", err.message);
    throw new HttpError(502, "Support is not reachable right now. Please try again later.");
  }
}

// Per process, which is enough for a single container.
const lastRead = new Map<string, number>();
const notified = new Set<string>();
/** The open chat asks every few seconds; this long after, the user has left it. */
const readingMs = 30_000;

/** Every message with the team, oldest first. */
export async function listMessages(user: AuthUser): Promise<SupportMessage[]> {
  const messages = await reachable(
    configured()
      .messages(contactId(user))
      // Nobody wrote yet, so there is no contact.
      .catch((err: unknown) => {
        if (err instanceof UnknownContact) return [];
        throw err;
      }),
  );
  const email = user.email.toLowerCase();
  lastRead.set(email, Date.now());
  notified.delete(email);
  return messages.map(({ id, text, fromTeam, author, at }) => ({
    id,
    text,
    isFromTeam: fromTeam,
    author,
    sentAt: new Date(at).toISOString(),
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
  const chat = configured();
  const contact = contactId(user);
  await reachable(
    // Answers with the existing contact when there is one.
    chat
      .createContact({
        identifier: user.id,
        sourceId: contact,
        name: user.name || user.email,
        // Chatwoot joins contacts by this field, so only an address that belongs to the user.
        verifiedEmail: user.verified ? user.email : undefined,
      })
      .then(() =>
        chat.send(contact, text, { attributes: { language: getLanguage(), email: user.email } }),
      ),
  );
  return listMessages(user);
}

/** Emails the user about an answer: once until they read it, and not while they are reading. */
export async function notifyReply(event: unknown): Promise<void> {
  const reply = readReply(event);
  const known = reply?.email ?? reply?.attributes.email;
  const email = typeof known === "string" ? known.toLowerCase() : null;
  if (!email || notified.has(email)) return;
  if (Date.now() - (lastRead.get(email) ?? 0) < readingMs) return;

  notified.add(email);
  const chosen = reply?.attributes.language;
  try {
    await inLanguage(isLanguage(chosen) ? chosen : parseAcceptLanguage(null), () =>
      sendSupportReplyEmail(email),
    );
  } catch (err) {
    notified.delete(email);
    throw err;
  }
}
