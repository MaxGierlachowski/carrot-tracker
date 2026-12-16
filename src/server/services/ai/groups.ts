/**
 * Sorting out what categorization could not: unconfirmed rows filed under
 * "other" or marked for review, grouped by merchant so the user can file a
 * whole group with one choice. Groups whose merchants read alike (e.g.
 * "Cafe Central" and "Cafe Central Wien") are merged.
 */
import type PocketBase from "pocketbase";

import { setSimilarity, trigramSet } from "@/lib/merchantKey";
import type { Id, OpenGroup } from "@/shared/types";

import * as repo from "../../repositories/categorization";
import * as transferLinks from "../../repositories/transferLinks";
import { prepare } from "./decide";

/** Merchant keys at least this alike land in one group. */
const MERGE_SIMILARITY = 0.6;

interface Draft extends OpenGroup {
  grams: Set<string>;
  votes: Map<string, number>;
}

function mostCommon(votes: ReadonlyMap<string, number>): string {
  return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "other";
}

/** Pure: the groups for these rows, biggest first. */
export function groupOpenRows(rows: readonly repo.CategorizationRow[]): OpenGroup[] {
  const drafts: Draft[] = [];
  for (const row of rows) {
    const merchant = prepare({ ref: row.id, ...row }).merchant;
    const key = merchant.key || row.description.trim().toLowerCase();
    const grams = trigramSet(key);
    let group = drafts.find(
      (d) =>
        d.type === row.type && (d.key === key || setSimilarity(d.grams, grams) >= MERGE_SIMILARITY),
    );
    if (!group) {
      group = {
        key,
        type: row.type,
        name: merchant.key ? merchant.name : row.description.trim(),
        count: 0,
        total: 0,
        samples: [],
        category: "other",
        ids: [],
        grams,
        votes: new Map(),
      };
      drafts.push(group);
    }
    group.count++;
    group.total += Math.abs(row.amount);
    group.ids.push(row.id);
    group.votes.set(row.category, (group.votes.get(row.category) ?? 0) + 1);
    if (group.samples.length < 3 && !group.samples.includes(row.description)) {
      group.samples.push(row.description);
    }
  }
  return drafts
    .map(({ grams: _grams, votes, ...g }) => ({
      ...g,
      total: Math.round(g.total * 100) / 100,
      category: mostCommon(votes),
    }))
    .sort((a, b) => b.count - a.count || b.total - a.total);
}

/** The tracker's open groups. Transfer legs are left out: they are not spending. */
export async function listOpenGroups(pb: PocketBase, trackerId: Id): Promise<OpenGroup[]> {
  const [rows, links] = await Promise.all([
    repo.listOpen(pb, trackerId),
    transferLinks.listForTracker(pb, trackerId),
  ]);
  const legs = new Set(
    links.filter((l) => l.status === "active").flatMap((l) => [l.expenseId, l.incomeId]),
  );
  return groupOpenRows(rows.filter((r) => !legs.has(r.id)));
}
