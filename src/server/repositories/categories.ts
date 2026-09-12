/**
 * Per-tracker categories.
 *
 * Fully editable: a category can be renamed or removed after it is created.
 */
import type PocketBase from "pocketbase";

import type { Category, Id, TransactionType } from "@/shared/types";

import { and, f } from "../db/filter";

interface CategoryRecord {
  id: string;
  tracker: string;
  name: string;
  type: TransactionType;
  emoji: string;
}

const DEFAULT_EMOJI = "📌";

const toCategory = (r: CategoryRecord): Category => ({
  id: r.id,
  name: r.name,
  type: r.type,
  emoji: r.emoji || DEFAULT_EMOJI,
});

export async function listForTracker(
  pb: PocketBase,
  trackerId: Id,
  type?: TransactionType,
): Promise<Category[]> {
  const rows = await pb.collection("categories").getFullList<CategoryRecord>({
    filter: and(
      f("tracker = {:tracker}", { tracker: trackerId }),
      type ? f("type = {:type}", { type }) : null,
    ),
    sort: "name",
  });
  return rows.map(toCategory);
}

export async function create(
  pb: PocketBase,
  trackerId: Id,
  data: { name: string; type: TransactionType; emoji?: string },
): Promise<Category> {
  const rec = await pb.collection("categories").create<CategoryRecord>({
    tracker: trackerId,
    name: data.name.trim().toLowerCase(),
    type: data.type,
    emoji: data.emoji || DEFAULT_EMOJI,
  });
  return toCategory(rec);
}

export async function update(
  pb: PocketBase,
  id: Id,
  data: { name?: string; emoji?: string },
): Promise<Category> {
  const body: Record<string, unknown> = {};
  if (data.name !== undefined) body.name = data.name.trim().toLowerCase();
  if (data.emoji !== undefined) body.emoji = data.emoji || DEFAULT_EMOJI;
  return toCategory(await pb.collection("categories").update<CategoryRecord>(id, body));
}

export async function remove(pb: PocketBase, id: Id): Promise<void> {
  await pb.collection("categories").delete(id);
}
