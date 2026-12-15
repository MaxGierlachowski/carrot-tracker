/**
 * Personal access tokens for the MCP endpoint.
 *
 * Only a SHA-256 of each token is stored. The plaintext exists exactly once, in
 * the response to the request that created it; after that a leaked database
 * cannot be replayed against the API.
 *
 * Creation and lookup-by-hash go through the superuser client: the hash is
 * computed here rather than sent by the user, and a lookup happens before the
 * caller is authenticated at all. Listing and revoking run as the user, so the
 * collection rules keep each person to their own tokens.
 */
import { createHash, randomBytes } from "node:crypto";

import type PocketBase from "pocketbase";

import type { ApiToken, Id } from "@/shared/types";

import { isNotFound } from "../db/errors";
import { f } from "../db/filter";

const COLLECTION = "api_tokens";

/** Recognisable in a secret scanner and in a pasted config. */
export const TOKEN_PREFIX = "ct_";

interface ApiTokenRecord {
  id: string;
  user: string;
  tracker: string;
  name: string;
  token_prefix: string;
  last_used: string;
  created: string;
}

const toToken = (r: ApiTokenRecord): ApiToken => ({
  id: r.id,
  name: r.name,
  trackerId: r.tracker,
  prefix: r.token_prefix,
  lastUsed: r.last_used || null,
  created: r.created,
});

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** 32 random bytes, base64url: 256 bits, URL-safe so it can sit in a path. */
export function generateToken(): string {
  return `${TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
}

/** Cheap shape check before any database work, so junk never reaches a filter. */
export function looksLikeToken(value: string): boolean {
  return /^ct_[A-Za-z0-9_-]{43}$/.test(value);
}

export async function listForUser(pb: PocketBase, userId: Id): Promise<ApiToken[]> {
  const rows = await pb.collection(COLLECTION).getFullList<ApiTokenRecord>({
    filter: f("user = {:user}", { user: userId }),
    sort: "-created",
  });
  return rows.map(toToken);
}

export async function create(
  adminPb: PocketBase,
  data: { userId: Id; trackerId: Id; name: string },
): Promise<{ token: ApiToken; plaintext: string }> {
  const plaintext = generateToken();
  const rec = await adminPb.collection(COLLECTION).create<ApiTokenRecord>({
    user: data.userId,
    tracker: data.trackerId,
    name: data.name.trim(),
    token_hash: hashToken(plaintext),
    token_prefix: plaintext.slice(0, 11),
  });
  return { token: toToken(rec), plaintext };
}

export interface ResolvedToken {
  id: Id;
  userId: Id;
  trackerId: Id;
  lastUsed: string | null;
}

/** The token's owner and tracker, or null when no such token exists. */
export async function findByPlaintext(
  adminPb: PocketBase,
  plaintext: string,
): Promise<ResolvedToken | null> {
  if (!looksLikeToken(plaintext)) return null;
  try {
    const rec = await adminPb
      .collection(COLLECTION)
      .getFirstListItem<ApiTokenRecord>(f("token_hash = {:hash}", { hash: hashToken(plaintext) }), {
        fields: "id,user,tracker,last_used",
      });
    return {
      id: rec.id,
      userId: rec.user,
      trackerId: rec.tracker,
      lastUsed: rec.last_used || null,
    };
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

export async function touch(adminPb: PocketBase, id: Id): Promise<void> {
  await adminPb.collection(COLLECTION).update(id, { last_used: new Date().toISOString() });
}

export async function remove(pb: PocketBase, id: Id): Promise<void> {
  await pb.collection(COLLECTION).delete(id);
}
