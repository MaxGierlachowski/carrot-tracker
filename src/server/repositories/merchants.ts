/**
 * Merchants: a globally shared reference table, not tracker-scoped.
 *
 * Reads go through the user's client (everyone may read). Writes require the
 * superuser client, which closes a hole in the old RLS where any authenticated
 * user could edit or delete entries every other user depended on.
 */
import type PocketBase from "pocketbase";

import type { Id, MerchantSummary } from "@/shared/types";

import { isNotFound, isUniqueViolation } from "../db/errors";
import { chunkIds, f, inList } from "../db/filter";

export interface Merchant extends MerchantSummary {
  description: string | null;
  websiteUrl: string | null;
  category: string | null;
  /** Normalized merchant key (src/lib/merchantKey.ts); null on legacy rows. */
  key: string | null;
}

interface MerchantRecord {
  id: string;
  name: string;
  domain: string;
  logo_url: string;
  description: string;
  website_url: string;
  category: string;
  key?: string;
}

const toMerchant = (r: MerchantRecord): Merchant => ({
  id: r.id,
  name: r.name,
  domain: r.domain || null,
  logoUrl: r.logo_url || null,
  description: r.description || null,
  websiteUrl: r.website_url || null,
  category: r.category || null,
  key: r.key || null,
});

export async function findByName(pb: PocketBase, name: string): Promise<Merchant | null> {
  try {
    const rec = await pb
      .collection("merchants")
      .getFirstListItem<MerchantRecord>(f("name = {:name}", { name }));
    return toMerchant(rec);
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

export async function getManyByIds(pb: PocketBase, ids: readonly Id[]): Promise<Merchant[]> {
  if (!ids.length) return [];
  const rows = await pb
    .collection("merchants")
    .getFullList<MerchantRecord>({ filter: inList("id", ids), batch: 500 });
  return rows.map(toMerchant);
}

export interface MerchantInput {
  name: string;
  domain?: string | null;
  logoUrl?: string | null;
  description?: string | null;
  websiteUrl?: string | null;
  category?: string | null;
  key?: string | null;
}

function toRecord(data: MerchantInput): Record<string, unknown> {
  return {
    name: data.name.trim(),
    domain: data.domain ?? "",
    logo_url: data.logoUrl ?? "",
    description: data.description ?? "",
    website_url: data.websiteUrl ?? "",
    category: data.category ?? "",
    key: data.key ?? "",
  };
}

/**
 * Finds a merchant by name or creates it.
 *
 * Two statement imports resolving the same merchant at once will race; the
 * unique index on `name` decides, and the loser re-reads the winner's row
 * rather than failing. This replaces the Postgres 23505 retry.
 */
export async function findOrCreate(adminPb: PocketBase, data: MerchantInput): Promise<Merchant> {
  const existing = await findByName(adminPb, data.name);
  if (existing) return existing;
  try {
    const rec = await adminPb.collection("merchants").create<MerchantRecord>(toRecord(data));
    return toMerchant(rec);
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    const won = await findByName(adminPb, data.name);
    if (!won) throw err;
    return won;
  }
}

export async function update(
  adminPb: PocketBase,
  id: Id,
  data: Partial<MerchantInput>,
): Promise<Merchant> {
  const body: Record<string, unknown> = {};
  if (data.name !== undefined) body.name = data.name.trim();
  if (data.domain !== undefined) body.domain = data.domain ?? "";
  if (data.logoUrl !== undefined) body.logo_url = data.logoUrl ?? "";
  if (data.description !== undefined) body.description = data.description ?? "";
  if (data.websiteUrl !== undefined) body.website_url = data.websiteUrl ?? "";
  if (data.category !== undefined) body.category = data.category ?? "";
  if (data.key !== undefined) body.key = data.key ?? "";
  return toMerchant(await adminPb.collection("merchants").update<MerchantRecord>(id, body));
}

/** Merchants carrying any of these keys, by key. */
export async function findByKeys(
  pb: PocketBase,
  keys: readonly string[],
): Promise<Map<string, Merchant>> {
  const out = new Map<string, Merchant>();
  for (const chunk of chunkIds(keys)) {
    if (!chunk.length) continue;
    const rows = await pb
      .collection("merchants")
      .getFullList<MerchantRecord>({ filter: inList("key", chunk), batch: 500 });
    for (const r of rows) if (r.key) out.set(r.key, toMerchant(r));
  }
  return out;
}

/** Merchants with any of these exact names, by name. */
export async function findByNames(
  pb: PocketBase,
  names: readonly string[],
): Promise<Map<string, Merchant>> {
  const out = new Map<string, Merchant>();
  for (const chunk of chunkIds(names)) {
    if (!chunk.length) continue;
    const rows = await pb
      .collection("merchants")
      .getFullList<MerchantRecord>({ filter: inList("name", chunk), batch: 500 });
    for (const r of rows) out.set(r.name, toMerchant(r));
  }
  return out;
}
