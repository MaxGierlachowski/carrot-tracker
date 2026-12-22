/**
 * Bank connections (one PSD2 consent each) and the accounts under them.
 *
 * Reads run as the user, so members only ever see their own trackers'
 * connections. Writes take the superuser client: the rows hold the session id
 * and the bank's account uids, hidden fields the server alone manages, and the
 * scheduled sync updates them with no user request behind it. Callers check
 * membership (and ownership, to connect or remove a bank) first.
 */
import type PocketBase from "pocketbase";

import type {
  BankAccount,
  BankConnection,
  BankConnectionStatus,
  DateString,
  Id,
} from "@/shared/types";

import { isNotFound } from "../db/errors";
import { f, inList, or } from "../db/filter";

interface ConnectionRecord {
  id: string;
  tracker: string;
  user: string;
  aspsp_name: string;
  aspsp_country: string;
  status: BankConnectionStatus;
  auth_state?: string;
  session_id?: string;
  valid_until: string;
  last_synced: string;
  last_error: string;
}

interface AccountRecord {
  id: string;
  tracker: string;
  connection: string;
  account: string;
  uid?: string;
  iban: string;
  name: string;
  custom_name: string;
  details: string;
  currency: string;
  balance: number | null;
  balance_at: string;
  sync_enabled: boolean;
  sync_from: string;
  last_booking_date: string;
  last_synced: string;
  last_error: string;
}

const toAccount = (r: AccountRecord): BankAccount => ({
  id: r.id,
  connectionId: r.connection,
  name: r.custom_name || r.name,
  bankName: r.name,
  customName: r.custom_name || null,
  details: r.details || null,
  iban: r.iban || null,
  currency: r.currency || null,
  // PocketBase stores an unset number as 0; balance_at tells a real zero apart.
  balance: r.balance_at ? (r.balance ?? 0) : null,
  balanceAt: r.balance_at || null,
  accountId: r.account || null,
  syncEnabled: Boolean(r.sync_enabled),
  syncFrom: r.sync_from || null,
  lastBookingDate: r.last_booking_date || null,
  lastSynced: r.last_synced || null,
  lastError: r.last_error || null,
});

const toConnection = (r: ConnectionRecord, accounts: BankAccount[]): BankConnection => ({
  id: r.id,
  bankName: r.aspsp_name,
  country: r.aspsp_country,
  status: r.status,
  validUntil: r.valid_until || null,
  lastSynced: r.last_synced || null,
  lastError: r.last_error || null,
  userId: r.user,
  accounts,
});

/** Server-side view of a connection, with the fields clients never see. */
export interface ConnectionSecrets {
  id: Id;
  trackerId: Id;
  userId: Id;
  status: BankConnectionStatus;
  sessionId: string | null;
  authState: string | null;
  bankName: string;
  country: string;
  validUntil: string | null;
  lastSynced: string | null;
}

const toSecrets = (r: ConnectionRecord): ConnectionSecrets => ({
  id: r.id,
  trackerId: r.tracker,
  userId: r.user,
  status: r.status,
  sessionId: r.session_id || null,
  authState: r.auth_state || null,
  bankName: r.aspsp_name,
  country: r.aspsp_country,
  validUntil: r.valid_until || null,
  lastSynced: r.last_synced || null,
});

/** Server-side view of a bank account, including the bank's uid for it. */
export interface AccountSecrets extends BankAccount {
  uid: string;
  trackerId: Id;
}

const toAccountSecrets = (r: AccountRecord): AccountSecrets => ({
  ...toAccount(r),
  uid: r.uid ?? "",
  trackerId: r.tracker,
});

// ------------------------------------------------------------------ reads

export async function listForTracker(pb: PocketBase, trackerId: Id): Promise<BankConnection[]> {
  const filter = f("tracker = {:tracker}", { tracker: trackerId });
  const [connections, accounts] = await Promise.all([
    pb.collection("bank_connections").getFullList<ConnectionRecord>({ filter, sort: "created" }),
    pb.collection("bank_accounts").getFullList<AccountRecord>({ filter, sort: "name" }),
  ]);
  return connections.map((c) =>
    toConnection(c, accounts.filter((a) => a.connection === c.id).map(toAccount)),
  );
}

export async function getConnectionSecrets(
  adminPb: PocketBase,
  id: Id,
): Promise<ConnectionSecrets | null> {
  try {
    return toSecrets(await adminPb.collection("bank_connections").getOne<ConnectionRecord>(id));
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

export async function findByAuthState(
  adminPb: PocketBase,
  state: string,
): Promise<ConnectionSecrets | null> {
  try {
    const rec = await adminPb
      .collection("bank_connections")
      .getFirstListItem<ConnectionRecord>(
        f("auth_state = {:state} && status = 'pending'", { state }),
      );
    return toSecrets(rec);
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

/** Every active connection, across all trackers, for the scheduler. */
export async function listActive(adminPb: PocketBase): Promise<ConnectionSecrets[]> {
  const rows = await adminPb
    .collection("bank_connections")
    .getFullList<ConnectionRecord>({ filter: "status = 'active'" });
  return rows.map(toSecrets);
}

/** The user's own connections, plus everyone's in trackers about to be deleted. */
export async function listForDeletion(
  adminPb: PocketBase,
  userId: Id,
  trackerIds: readonly Id[],
): Promise<ConnectionSecrets[]> {
  const rows = await adminPb.collection("bank_connections").getFullList<ConnectionRecord>({
    filter: or(f("user = {:user}", { user: userId }), inList("tracker", trackerIds)),
  });
  return rows.map(toSecrets);
}

export async function listAccountSecrets(
  adminPb: PocketBase,
  connectionId: Id,
): Promise<AccountSecrets[]> {
  const rows = await adminPb.collection("bank_accounts").getFullList<AccountRecord>({
    filter: f("connection = {:c}", { c: connectionId }),
  });
  return rows.map(toAccountSecrets);
}

export async function listTrackerAccountSecrets(
  adminPb: PocketBase,
  trackerId: Id,
): Promise<AccountSecrets[]> {
  const rows = await adminPb.collection("bank_accounts").getFullList<AccountRecord>({
    filter: f("tracker = {:t}", { t: trackerId }),
  });
  return rows.map(toAccountSecrets);
}

export async function getAccountSecrets(
  adminPb: PocketBase,
  id: Id,
): Promise<AccountSecrets | null> {
  try {
    return toAccountSecrets(await adminPb.collection("bank_accounts").getOne<AccountRecord>(id));
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

// ----------------------------------------------------------------- writes

export async function createPending(
  adminPb: PocketBase,
  data: { trackerId: Id; userId: Id; bankName: string; country: string; authState: string },
): Promise<Id> {
  const rec = await adminPb.collection("bank_connections").create<ConnectionRecord>({
    tracker: data.trackerId,
    user: data.userId,
    aspsp_name: data.bankName,
    aspsp_country: data.country,
    status: "pending",
    auth_state: data.authState,
  });
  return rec.id;
}

export interface ConnectionPatch {
  status?: BankConnectionStatus;
  sessionId?: string | null;
  authState?: string | null;
  validUntil?: string | null;
  lastSynced?: string | null;
  lastError?: string | null;
}

export async function updateConnection(
  adminPb: PocketBase,
  id: Id,
  patch: ConnectionPatch,
): Promise<void> {
  const body: Record<string, unknown> = {};
  if (patch.status !== undefined) body.status = patch.status;
  if (patch.sessionId !== undefined) body.session_id = patch.sessionId ?? "";
  if (patch.authState !== undefined) body.auth_state = patch.authState ?? "";
  if (patch.validUntil !== undefined) body.valid_until = patch.validUntil ?? "";
  if (patch.lastSynced !== undefined) body.last_synced = patch.lastSynced ?? "";
  if (patch.lastError !== undefined) body.last_error = (patch.lastError ?? "").slice(0, 1000);
  await adminPb.collection("bank_connections").update(id, body);
}

export async function removeConnection(adminPb: PocketBase, id: Id): Promise<void> {
  // bank_accounts cascade; imported transactions stay.
  await adminPb.collection("bank_connections").delete(id);
}

/**
 * Records the accounts a consent covers. Re-authorizing the same bank returns
 * the same uids, so existing rows (and the user's mapping) are kept.
 */
export async function upsertAccount(
  adminPb: PocketBase,
  data: {
    trackerId: Id;
    connectionId: Id;
    uid: string;
    iban: string | null;
    name: string;
    details?: string | null;
    customName?: string | null;
    currency: string | null;
    accountId?: Id | null;
    syncFrom?: DateString | null;
  },
): Promise<BankAccount> {
  let existing: AccountRecord | null;
  try {
    existing = await adminPb
      .collection("bank_accounts")
      .getFirstListItem<AccountRecord>(
        f("connection = {:c} && uid = {:u}", { c: data.connectionId, u: data.uid }),
      );
  } catch (err) {
    if (!isNotFound(err)) throw err;
    existing = null;
  }

  const common = {
    iban: data.iban ?? "",
    name: data.name.slice(0, 255),
    details: (data.details ?? "").slice(0, 255),
    currency: data.currency ?? "",
  };
  if (existing) {
    return toAccount(
      await adminPb.collection("bank_accounts").update<AccountRecord>(existing.id, common),
    );
  }
  return toAccount(
    await adminPb.collection("bank_accounts").create<AccountRecord>({
      ...common,
      tracker: data.trackerId,
      connection: data.connectionId,
      uid: data.uid,
      account: data.accountId ?? "",
      custom_name: data.customName ?? "",
      sync_enabled: Boolean(data.accountId),
      sync_from: data.syncFrom ?? "",
    }),
  );
}

export interface AccountPatch {
  accountId?: Id | null;
  name?: string;
  customName?: string | null;
  details?: string | null;
  balance?: { amount: number; at: string } | null;
  syncEnabled?: boolean;
  syncFrom?: DateString | null;
  lastBookingDate?: DateString | null;
  lastSynced?: string | null;
  lastError?: string | null;
}

export async function updateAccount(
  adminPb: PocketBase,
  id: Id,
  patch: AccountPatch,
): Promise<BankAccount> {
  const body: Record<string, unknown> = {};
  if (patch.accountId !== undefined) body.account = patch.accountId ?? "";
  if (patch.name !== undefined) body.name = patch.name.slice(0, 255);
  if (patch.customName !== undefined) body.custom_name = (patch.customName ?? "").slice(0, 100);
  if (patch.details !== undefined) body.details = (patch.details ?? "").slice(0, 255);
  if (patch.balance !== undefined) {
    body.balance = patch.balance?.amount ?? 0;
    body.balance_at = patch.balance?.at ?? "";
  }
  if (patch.syncEnabled !== undefined) body.sync_enabled = patch.syncEnabled;
  if (patch.syncFrom !== undefined) body.sync_from = patch.syncFrom ?? "";
  if (patch.lastBookingDate !== undefined) body.last_booking_date = patch.lastBookingDate ?? "";
  if (patch.lastSynced !== undefined) body.last_synced = patch.lastSynced ?? "";
  if (patch.lastError !== undefined) body.last_error = (patch.lastError ?? "").slice(0, 1000);
  return toAccount(await adminPb.collection("bank_accounts").update<AccountRecord>(id, body));
}
