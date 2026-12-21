import { Landmark, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { IconTile } from "@/components/react/shared/IconTile";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useAccounts } from "@/hooks/useAccounts";
import { useApi } from "@/hooks/useApi";
import { useConfirm } from "@/hooks/useConfirm";
import { api, errorMessage } from "@/lib/api-client";
import { summarizeSync, type SyncOutcome } from "@/lib/bankSync";
import { t } from "@/lib/i18n";
import type { BankConnection } from "@/shared/types";

import { BankConnectionCard } from "./BankConnectionCard";
import { BankPicker } from "./BankPicker";

interface ConnectionsResponse {
  configured: boolean;
  data: BankConnection[];
}

/** `?bank=` is what the bank's consent page sent the user back with. */
const callbackMessages: Record<string, () => void> = {
  connected: () =>
    toast.success(t("Bank connected. Choose which account each bank account books into.")),
  cancelled: () => toast.info(t("Bank connection cancelled.")),
  invalid: () => toast.error(t("That bank link was not valid. Start again from here.")),
  error: () => toast.error(t("The bank connection could not be completed. Try again.")),
};

interface BankSyncSettingsProps {
  isOwner: boolean;
}

/**
 * Settings · Bank sync: connect banks over PSD2 (Enable Banking), map each
 * bank account (every N26 Space is one) to a tracker account, and sync.
 */
export default function BankSyncSettings({ isOwner }: BankSyncSettingsProps) {
  const { data, error, isLoading, refetch } = useApi<ConnectionsResponse>("/api/bank/connections");
  const { accounts } = useAccounts();
  const { confirm, dialogProps } = useConfirm();
  const [isPicking, setIsPicking] = useState(false);
  const [connectingBank, setConnectingBank] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("bank");
    if (!result) return;
    callbackMessages[result]?.();
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const connect = async (bank: { name: string; country: string }) => {
    setConnectingBank(bank.name);
    try {
      const { url } = await api.post<{ url: string }>("/api/bank/connections", {
        bankName: bank.name,
        country: bank.country,
      });
      window.location.href = url;
    } catch (err) {
      toast.error(errorMessage(err));
      setConnectingBank(null);
    }
  };

  const sync = async (c: BankConnection) => {
    setSyncingId(c.id);
    try {
      const outcome = await api.post<SyncOutcome>(`/api/bank/connections/${c.id}/sync`);
      (outcome.status === "ok" ? toast.success : toast.warning)(summarizeSync(outcome));
      await refetch();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSyncingId(null);
    }
  };

  const disconnect = async (c: BankConnection) => {
    const ok = await confirm({
      title: t("Disconnect {bankName}?", { bankName: c.bankName }),
      description: t(
        "The bank consent ends and syncing stops. Transactions already imported stay in the tracker.",
      ),
      confirmLabel: t("Disconnect"),
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/api/bank/connections/${c.id}`);
      toast.success(t("Bank disconnected"));
      await refetch();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  if (isLoading)
    return <LoadingSkeleton variant="cards" count={2} label={t("Loading bank sync")} />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const connections = data?.data ?? [];

  return (
    <>
      <div className="flex flex-col gap-3 rounded-xl bg-muted px-4 py-3.5 text-sm sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center gap-3">
          <IconTile icon={Landmark} kind="brand" />
          <p>
            {data?.configured
              ? t(
                  "Booked transactions sync about every 6 hours through Enable Banking (PSD2). Banks allow about 4 automatic fetches a day.",
                )
              : t(
                  "Bank sync is not set up on this server yet. The operator sets ENABLE_BANKING_APP_ID and ENABLE_BANKING_PRIVATE_KEY (see docs/BANK_SYNC.md).",
                )}
          </p>
        </div>
        {isOwner && data?.configured && !isPicking && (
          <Button onClick={() => setIsPicking(true)}>
            <Plus aria-hidden="true" />
            {t("Connect a bank")}
          </Button>
        )}
      </div>

      {isPicking && (
        <BankPicker
          connectingBank={connectingBank}
          onConnect={connect}
          onCancel={() => setIsPicking(false)}
        />
      )}

      {data?.configured && connections.length === 0 && !isPicking && (
        <p className="px-1 text-sm text-muted-foreground">{t("No bank connected yet.")}</p>
      )}

      {connections.map((c) => (
        <BankConnectionCard
          key={c.id}
          connection={c}
          accounts={accounts}
          isOwner={isOwner}
          isSyncing={syncingId === c.id}
          isConnecting={connectingBank !== null}
          onSync={() => sync(c)}
          onRenew={() => connect({ name: c.bankName, country: c.country })}
          onDisconnect={() => disconnect(c)}
          onSaved={refetch}
        />
      ))}

      <ConfirmDialog {...dialogProps} />
    </>
  );
}
