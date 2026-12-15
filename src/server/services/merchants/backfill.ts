/**
 * Links every transaction of a tracker to its merchant, and gives as many
 * merchants as possible a brand name, a domain and a logo.
 *
 * Merchants are resolved by normalized key, so the hundreds of spellings of
 * one merchant collapse into one row. Keys the brand table does not know are
 * sent to the model in batches for a canonical name and domain, once per key.
 * Idempotent: a second run changes nothing it already got right.
 */
import type PocketBase from "pocketbase";

import type { MerchantIdentity } from "@/lib/merchantKey";
import type { Id, MerchantBackfillResult } from "@/shared/types";

import * as repo from "../../repositories/categorization";
import * as merchantsRepo from "../../repositories/merchants";
import { getTrackerAi } from "../ai/client";
import { prepare } from "../ai/decide";
import { identifyMerchants } from "../ai/llm";
import { findLogo } from "./logos";
import { resolveMerchants } from "./resolution";

const PAGE_SIZE = 500;
/** Upper bound on keys sent to the model in one run. */
const MAX_AI_KEYS = 600;
const LOGO_CONCURRENCY = 5;

export interface BackfillOptions {
  useAi?: boolean;
  fetchImpl?: typeof fetch;
}

async function allRows(pb: PocketBase, trackerId: Id): Promise<repo.CategorizationRow[]> {
  const out: repo.CategorizationRow[] = [];
  for (let page = 1; ; page++) {
    const { rows, totalPages } = await repo.pageRows(pb, trackerId, page, PAGE_SIZE);
    out.push(...rows);
    if (page >= totalPages) return out;
  }
}

const needsLogo = (m: { domain: string | null; logo_url: string | null }) =>
  Boolean(m.domain) && (!m.logo_url || m.logo_url.includes("clearbit.com"));

export async function backfillMerchants(
  pb: PocketBase,
  adminPb: PocketBase,
  trackerId: Id,
  opts: BackfillOptions = {},
): Promise<MerchantBackfillResult> {
  const rows = await allRows(pb, trackerId);
  const identities = new Map<string, MerchantIdentity>();
  const rowKeys = rows.map((row) => {
    const { merchant } = prepare({ ref: row.id, ...row });
    if (merchant.key && !identities.has(merchant.key)) identities.set(merchant.key, merchant);
    return merchant.key;
  });

  // Ask the model only about keys with no brand and no stored domain yet.
  let aiLookups = 0;
  if (opts.useAi !== false) {
    const stored = await merchantsRepo.findByKeys(adminPb, [...identities.keys()]);
    const unknown = [...identities.values()]
      .filter((m) => !m.brand && !stored.get(m.key)?.domain)
      .slice(0, MAX_AI_KEYS);
    const ai = unknown.length ? await getTrackerAi(adminPb, trackerId) : null;
    if (ai?.client && unknown.length) {
      const answers = await identifyMerchants(
        { client: ai.client, model: ai.model },
        unknown.map((m) => m.name),
      );
      aiLookups = unknown.length;
      unknown.forEach((m, i) => {
        const a = answers[i];
        if (!a) return;
        identities.set(m.key, { ...m, name: a.name ?? m.name, domain: a.domain ?? m.domain });
      });
    }
  }

  const errors: string[] = [];
  const merchants = await resolveMerchants(adminPb, [...identities.values()]);

  // Verify logos of merchants that have none, a dead Clearbit one, or were
  // just created with an unverified URL.
  const toCheck = [...merchants.values()].filter((m) => m.isNew || needsLogo(m));
  let logosFetched = 0;
  for (let i = 0; i < toCheck.length; i += LOGO_CONCURRENCY) {
    await Promise.all(
      toCheck.slice(i, i + LOGO_CONCURRENCY).map(async (m) => {
        if (!m.domain) return;
        try {
          const logo = await findLogo(m.domain, opts.fetchImpl);
          if (logo !== m.logo_url) await merchantsRepo.update(adminPb, m.id, { logoUrl: logo });
          m.logo_url = logo;
          if (logo) logosFetched++;
        } catch (err) {
          errors.push(`logo for ${m.name}: ${err instanceof Error ? err.message : "failed"}`);
        }
      }),
    );
  }

  const writes: repo.CategoryWrite[] = [];
  let rowsWithBrand = 0;
  let rowsWithLogo = 0;
  rows.forEach((row, i) => {
    const merchant = merchants.get(rowKeys[i]!);
    if (!merchant) return;
    if (merchant.domain) rowsWithBrand++;
    if (merchant.logo_url) rowsWithLogo++;
    if (row.merchantId !== merchant.id) writes.push({ id: row.id, merchantId: merchant.id });
  });
  await repo.writeRows(pb, writes);

  const linked = rowKeys.filter((k) => k && merchants.has(k)).length;
  return {
    processed: rows.length,
    updated: writes.length,
    failed: errors.length,
    newMerchants: [...merchants.values()].filter((m) => m.isNew).length,
    logosFetched,
    remaining: rows.length - linked,
    isComplete: true,
    errors,
    merchants: new Set([...merchants.values()].map((m) => m.id)).size,
    rowsWithBrand,
    rowsWithLogo,
    aiLookups,
  };
}
