import { useState } from "react";

import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useConfirm } from "@/hooks/useConfirm";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { t } from "@/lib/i18n";

interface LeaveTrackerCardProps {
  trackerId: string;
  trackerName: string;
}

interface LeaveResponse {
  left: string;
  currentTrackerId: string | null;
}

/** Members only: give up access to the tracker. The owner cannot leave. */
export function LeaveTrackerCard({ trackerId, trackerName }: LeaveTrackerCardProps) {
  const { confirm, dialogProps } = useConfirm();
  const [isLeaving, setIsLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const leave = async () => {
    const ok = await confirm({
      title: t("Leave {trackerName}?", { trackerName }),
      description: t("You lose access to its transactions. The owner can invite you again."),
      confirmLabel: t("Leave tracker"),
      destructive: true,
    });
    if (!ok) return;
    setIsLeaving(true);
    setError(null);
    try {
      await api.post<LeaveResponse>(`/api/trackers/${trackerId}/leave`);
      emit("tracker-changed");
      // The session now acts in another tracker (or none); start over there.
      window.location.href = "/dashboard";
    } catch (err) {
      setError(errorMessage(err, t("You could not leave this tracker.")));
      setIsLeaving(false);
    }
  };

  return (
    <SectionCard
      title={t("Leave tracker")}
      description={t("Stop sharing {trackerName}. Your own bookings in it stay with the tracker.", {
        trackerName,
      })}
      action={
        <Button variant="outline" onClick={leave} disabled={isLeaving}>
          {isLeaving ? t("Leaving…") : t("Leave {trackerName}", { trackerName })}
        </Button>
      }
    >
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <ConfirmDialog {...dialogProps} />
    </SectionCard>
  );
}
