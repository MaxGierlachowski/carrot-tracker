import { useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useApi } from "@/hooks/useApi";
import { useConfirm } from "@/hooks/useConfirm";
import { api, errorMessage, withQuery } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { t, tn } from "@/lib/i18n";
import type { Invitation, TrackerMember } from "@/shared/types";

import { InviteCard } from "./InviteCard";
import { LeaveTrackerCard } from "./LeaveTrackerCard";
import { InvitationRow, MemberRow } from "./MemberRows";

interface MembersSettingsProps {
  trackerId: string;
  trackerName: string;
  currentUserId: string;
  isOwner: boolean;
}

interface MembersResponse {
  members: TrackerMember[];
  invitations: Invitation[];
}

/** Settings · Members: invite, resend or revoke invitations, remove members, leave. */
export default function MembersSettings({
  trackerId,
  trackerName,
  currentUserId,
  isOwner,
}: MembersSettingsProps) {
  const { data, error, isLoading, refetch } = useApi<MembersResponse>(
    `/api/trackers/${trackerId}/members`,
    { refreshOn: ["invitations-changed"] },
  );
  const { confirm, dialogProps } = useConfirm();
  const [resending, setResending] = useState<string | null>(null);
  const [resendErrors, setResendErrors] = useState<Record<string, string>>({});

  const members = data?.members ?? [];
  const invitations = data?.invitations ?? [];

  const remove = async (member: TrackerMember) => {
    const name = member.name?.trim() || member.email;
    const ok = await confirm({
      title: t("Remove {name}?", { name }),
      description: t("They lose access to {trackerName}. Their transactions stay.", {
        trackerName,
      }),
      confirmLabel: t("Remove member"),
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(withQuery(`/api/trackers/${trackerId}/members`, { userId: member.userId }));
      toast.success(t("{name} was removed", { name }));
      void refetch();
    } catch (err) {
      toast.error(errorMessage(err, t("The member could not be removed.")));
    }
  };

  const resend = async (invitation: Invitation) => {
    setResending(invitation.id);
    setResendErrors(({ [invitation.id]: _gone, ...rest }) => rest);
    try {
      await api.post(`/api/invitations/${invitation.id}/resend`);
      toast.success(t("Invitation sent again to {email}", { email: invitation.invitedEmail }));
      void refetch();
    } catch (err) {
      setResendErrors((prev) => ({ ...prev, [invitation.id]: errorMessage(err) }));
    } finally {
      setResending(null);
    }
  };

  const revoke = async (invitation: Invitation) => {
    const ok = await confirm({
      title: t("Revoke this invitation?"),
      description: t("The link sent to {email} stops working.", {
        email: invitation.invitedEmail,
      }),
      confirmLabel: t("Revoke"),
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/api/invitations/${invitation.id}`);
      emit("invitations-changed");
    } catch (err) {
      toast.error(errorMessage(err, t("The invitation could not be revoked.")));
    }
  };

  return (
    <>
      {isOwner && <InviteCard trackerId={trackerId} onInvited={() => void refetch()} />}

      <SectionCard
        flush
        title={t("Members")}
        description={
          data
            ? tn(
                "{count} person can see and edit this tracker",
                "{count} people can see and edit this tracker",
                members.length,
              )
            : t("Who can see this tracker")
        }
        contentClassName="[&>ul>li:first-child]:border-t-0"
      >
        {isLoading ? (
          <LoadingSkeleton count={2} label={t("Loading members")} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} className="m-4" />
        ) : (
          <ul>
            {members.map((m) => (
              <MemberRow
                key={m.userId}
                member={m}
                isSelf={m.userId === currentUserId}
                canRemove={isOwner && m.role !== "owner"}
                onRemove={() => remove(m)}
              />
            ))}
            {invitations.map((inv) => (
              <InvitationRow
                key={inv.id}
                invitation={inv}
                isResending={resending === inv.id}
                error={resendErrors[inv.id]}
                onResend={() => resend(inv)}
                onRevoke={() => revoke(inv)}
              />
            ))}
          </ul>
        )}
      </SectionCard>

      {!isOwner && <LeaveTrackerCard trackerId={trackerId} trackerName={trackerName} />}

      <ConfirmDialog {...dialogProps} />
    </>
  );
}
