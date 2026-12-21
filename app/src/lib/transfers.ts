import { t } from "@/lib/i18n";
import { router } from "expo-router";
import { Alert } from "react-native";

import { transferRoute } from "@/lib/rowDisplay";
import type { TransactionRow } from "@/lib/transactionQuery";
import { transferDetails, unlinkTransfer } from "@/lib/transferPair";

import { api } from "./api";
import { confirm, notify, notifyError } from "./feedback";
import { invalidateMoney } from "./queryClient";

const open = (id: string) => router.push({ pathname: "/transaction/[id]", params: { id } });

/** The web's TransferDetailDialog as a sheet: both sides, and splitting the pair. */
export function showTransfer(row: TransactionRow) {
  const pair = row.transferPair;
  if (!pair) return;
  const unlink = async (linkId: string) => {
    const ok = await confirm({
      title: t("Unlink these bookings?"),
      message: t("They count again as an expense and an income."),
      confirmLabel: t("Unlink"),
      isDestructive: true,
    });
    if (!ok) return;
    try {
      await unlinkTransfer(api, linkId);
      invalidateMoney();
      notify(t("Transfer unlinked"));
    } catch (err) {
      notifyError(err, t("Could not unlink the transfer"));
    }
  };
  Alert.alert(t("Transfer: {route}", { route: transferRoute(row) }), transferDetails(pair), [
    { text: t("Open outgoing"), onPress: () => open(pair.expenseId) },
    { text: t("Open incoming"), onPress: () => open(pair.incomeId) },
    ...(pair.linkId
      ? [
          {
            text: t("Unlink"),
            style: "destructive" as const,
            onPress: () => void unlink(pair.linkId!),
          },
        ]
      : [{ text: t("Close"), style: "cancel" as const }]),
  ]);
}
