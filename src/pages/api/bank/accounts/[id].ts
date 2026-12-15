import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { isUniqueViolation } from "@/server/db/errors";
import { getAdminPb } from "@/server/db/pb";
import { conflict, handle, json, notFound, parse, readBody } from "@/server/http";
import * as accountsRepo from "@/server/repositories/accounts";
import * as banking from "@/server/repositories/banking";
import { syncConnection } from "@/server/services/banking/sync";
import { recordId, updateBankAccountBody } from "@/shared/schemas";

/**
 * Chooses where a bank account's bookings go, from when, whether it syncs and
 * what it is called.
 * Linking an account (or switching sync on) runs its first sync straight away.
 */
export const PATCH = handle(async ({ params, request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  const adminPb = await getAdminPb();
  const bankAccount = await banking.getAccountSecrets(adminPb, parse(recordId, params.id));
  if (!bankAccount || bankAccount.trackerId !== trackerId) {
    throw notFound("Bank account not found");
  }
  const body = await readBody(request, updateBankAccountBody);

  let accountId = body.accountId;
  if (body.createAccountName) {
    try {
      const created = await accountsRepo.create(locals.pb, trackerId, {
        name: body.createAccountName,
        iban: bankAccount.iban,
      });
      accountId = created.id;
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict("An account with that name already exists");
      throw err;
    }
  } else if (accountId) {
    const owned = await accountsRepo.listForTracker(locals.pb, trackerId);
    if (!owned.some((a) => a.id === accountId)) throw notFound("Account not found");
  }

  const wasSyncing = bankAccount.syncEnabled && Boolean(bankAccount.accountId);
  const updated = await banking.updateAccount(adminPb, bankAccount.id, {
    accountId,
    syncFrom: body.syncFrom,
    customName: body.customName === undefined ? undefined : body.customName || null,
    // Linking implies syncing unless the caller said otherwise.
    syncEnabled: body.syncEnabled ?? (accountId ? true : accountId === null ? false : undefined),
  });

  const nowSyncing = updated.syncEnabled && Boolean(updated.accountId);
  const sync =
    nowSyncing && !wasSyncing
      ? await syncConnection(bankAccount.connectionId, { onlyAccountId: bankAccount.id })
      : null;

  return json({ data: { account: updated, sync } });
});
