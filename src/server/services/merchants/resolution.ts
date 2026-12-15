/**
 * Maps descriptions to rows of the global `merchants` table.
 *
 * A merchant is identified by its normalized key (src/lib/merchantKey.ts), so
 * "Kartenzahlung REWE Markt GmbH Berlin 4711" and "REWE SAGT DANKE" share one
 * merchant. The table holds identity only -- name, domain, logo -- and is
 * shared by every tracker. Which category a merchant belongs to is a
 * per-tracker question answered by rules, history and the AI, never here.
 *
 * Creating a merchant costs no model call: the brand table, or the AI answer
 * that categorized the row, already supplies the name and domain.
 */
import type PocketBase from "pocketbase";

import { identifyMerchant, type MerchantIdentity } from "@/lib/merchantKey";

import { isUniqueViolation } from "../../db/errors";
import * as merchantsRepo from "../../repositories/merchants";
import { logoUrlFor } from "./logos";

export interface ResolvedMerchant {
  key: string;
  name: string;
  domain?: string;
  confidence: "high" | "medium" | "low";
  source: "known" | "extracted";
}

/** Who a description names, without touching the database. */
export function resolveMerchant(description: string): ResolvedMerchant {
  const m = identifyMerchant(description);
  return {
    key: m.key,
    name: m.name,
    ...(m.domain ? { domain: m.domain } : {}),
    confidence: m.brand ? "high" : m.key ? "medium" : "low",
    source: m.brand ? "known" : "extracted",
  };
}

export interface MerchantResult {
  id: string;
  name: string;
  domain: string | null;
  logo_url: string | null;
  /** Legacy global category; no longer used for categorization. */
  category: string | null;
  isNew: boolean;
}

export type IdentityInput = Pick<MerchantIdentity, "key" | "name" | "domain">;

const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 2000;
const cache = new Map<string, { result: MerchantResult; at: number }>();

function cached(key: string): MerchantResult | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.result;
}

function remember(key: string, result: MerchantResult): void {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, { result: { ...result, isNew: false }, at: Date.now() });
}

const toResult = (m: merchantsRepo.Merchant, isNew: boolean): MerchantResult => ({
  id: m.id,
  name: m.name,
  domain: m.domain,
  logo_url: m.logoUrl,
  category: m.category,
  isNew,
});

/** Fills in a key, domain and logo the stored merchant lacks. */
async function enrich(
  adminPb: PocketBase,
  existing: merchantsRepo.Merchant,
  identity: IdentityInput,
): Promise<merchantsRepo.Merchant> {
  const patch: Partial<merchantsRepo.MerchantInput> = {};
  if (!existing.key) patch.key = identity.key;
  if (!existing.domain && identity.domain) {
    patch.domain = identity.domain;
    patch.websiteUrl = `https://${identity.domain}`;
  }
  const domain = existing.domain ?? identity.domain;
  if (!existing.logoUrl && domain) patch.logoUrl = logoUrlFor(domain);
  if (!Object.keys(patch).length) return existing;
  try {
    return await merchantsRepo.update(adminPb, existing.id, patch);
  } catch (err) {
    // Another merchant already owns this key; keep the row as it is.
    if (isUniqueViolation(err)) return existing;
    throw err;
  }
}

/**
 * The merchant row for each identity, by key, creating missing ones.
 * Identities without a key are skipped. Superuser client: merchants are
 * global and users may only read them.
 */
export async function resolveMerchants(
  adminPb: PocketBase,
  identities: readonly IdentityInput[],
): Promise<Map<string, MerchantResult>> {
  const out = new Map<string, MerchantResult>();
  const wanted = new Map<string, IdentityInput>();
  for (const id of identities) {
    if (!id.key) continue;
    const prior = wanted.get(id.key);
    if (!prior || (!prior.domain && id.domain)) wanted.set(id.key, id);
  }

  for (const [key, identity] of wanted) {
    const hit = cached(key);
    if (hit && (hit.domain || !identity.domain)) {
      out.set(key, hit);
      wanted.delete(key);
    }
  }
  if (!wanted.size) return out;

  const byKey = await merchantsRepo.findByKeys(adminPb, [...wanted.keys()]);
  const missing = [...wanted.values()].filter((i) => !byKey.has(i.key));
  const byName = await merchantsRepo.findByNames(
    adminPb,
    missing.map((i) => i.name),
  );

  for (const identity of wanted.values()) {
    const found = byKey.get(identity.key) ?? byName.get(identity.name);
    let merchant: merchantsRepo.Merchant;
    let isNew = false;
    if (found) {
      merchant = await enrich(adminPb, found, identity);
    } else {
      try {
        merchant = await merchantsRepo.findOrCreate(adminPb, {
          name: identity.name,
          key: identity.key,
          domain: identity.domain,
          websiteUrl: identity.domain ? `https://${identity.domain}` : null,
          logoUrl: logoUrlFor(identity.domain),
        });
        isNew = merchant.key === identity.key;
      } catch (err) {
        // Lost a race on the key: the winner's row is the answer.
        if (!isUniqueViolation(err)) throw err;
        const won = (await merchantsRepo.findByKeys(adminPb, [identity.key])).get(identity.key);
        if (!won) throw err;
        merchant = won;
      }
    }
    const result = toResult(merchant, isNew);
    remember(identity.key, result);
    out.set(identity.key, result);
  }
  return out;
}

/** One description's merchant, creating it if needed. Null when the
 *  description names nothing usable. */
export async function lookupOrCreateMerchant(
  adminPb: PocketBase,
  description: string,
): Promise<MerchantResult | null> {
  const identity = identifyMerchant(description ?? "");
  if (!identity.key) return null;
  return (await resolveMerchants(adminPb, [identity])).get(identity.key) ?? null;
}

export function clearMerchantCache(): void {
  cache.clear();
}
