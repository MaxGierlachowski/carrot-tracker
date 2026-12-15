/** Bank accounts within a tracker. */
import type PocketBase from "pocketbase";

import type { Account, Id } from "@/shared/types";

import { isNotFound } from "../db/errors";
import { f } from "../db/filter";
import { findInTracker } from "../db/scoped";

interface AccountRecord {
  id: string;
  tracker: string;
  name: string;
  iban: string;
}

const toAccount = (r: AccountRecord): Account => ({
  id: r.id,
  name: r.name,
  iban: r.iban || null,
});

export async function listForTracker(pb: PocketBase, trackerId: Id): Promise<Account[]> {
  const rows = await pb.collection("accounts").getFullList<AccountRecord>({
    filter: f("tracker = {:tracker}", { tracker: trackerId }),
    sort: "name",
  });
  return rows.map(toAccount);
}

export async function getById(pb: PocketBase, id: Id): Promise<Account | null> {
  try {
    return toAccount(await pb.collection("accounts").getOne<AccountRecord>(id));
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

export async function getInTracker(pb: PocketBase, trackerId: Id, id: Id): Promise<Account | null> {
  const rec = await findInTracker<AccountRecord>(pb, "accounts", trackerId, id);
  return rec ? toAccount(rec) : null;
}

export async function create(
  pb: PocketBase,
  trackerId: Id,
  data: { name: string; iban?: string | null },
): Promise<Account> {
  const rec = await pb.collection("accounts").create<AccountRecord>({
    tracker: trackerId,
    name: data.name.trim(),
    iban: data.iban?.trim() ?? "",
  });
  return toAccount(rec);
}

export async function update(
  pb: PocketBase,
  id: Id,
  data: { name?: string; iban?: string | null },
): Promise<Account> {
  const body: Record<string, unknown> = {};
  if (data.name !== undefined) body.name = data.name.trim();
  if (data.iban !== undefined) body.iban = data.iban?.trim() ?? "";
  return toAccount(await pb.collection("accounts").update<AccountRecord>(id, body));
}

export async function remove(pb: PocketBase, id: Id): Promise<void> {
  await pb.collection("accounts").delete(id);
}

export async function count(pb: PocketBase, trackerId: Id): Promise<number> {
  const res = await pb
    .collection("accounts")
    .getList(1, 1, { filter: f("tracker = {:tracker}", { tracker: trackerId }), fields: "id" });
  return res.totalItems;
}

/** Used by statement import to attach rows to the account the file came from. */
export async function findByIban(
  pb: PocketBase,
  trackerId: Id,
  iban: string,
): Promise<Account | null> {
  const normalized = iban.replace(/\s+/g, "").toUpperCase();
  if (!normalized) return null;
  try {
    const rec = await pb
      .collection("accounts")
      .getFirstListItem<AccountRecord>(
        f("tracker = {:tracker} && iban = {:iban}", { tracker: trackerId, iban: normalized }),
      );
    return toAccount(rec);
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}
