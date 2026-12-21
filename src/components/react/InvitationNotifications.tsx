import { Bell, Check, Loader2, Mail, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { useInvitations } from "@/hooks/useInvitations";
import { errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { t, tn } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface InvitationNotificationsProps {
  /** `sidebar`: a nav row with a count pill. `header`: a round bell with a dot. */
  variant?: "sidebar" | "header";
}

/** Invitations to other people's trackers, with Accept and Decline. */
export default function InvitationNotifications({
  variant = "sidebar",
}: InvitationNotificationsProps) {
  const { invitations, accept, decline } = useInvitations();
  const [isOpen, setIsOpen] = useState(false);
  const [pending, setPending] = useState<{ id: string; action: "accept" | "decline" } | null>(null);

  const count = invitations.length;
  const label = count > 0 ? t("Invitations, {count} new", { count }) : t("Invitations");

  const respond = async (id: string, action: "accept" | "decline") => {
    try {
      setPending({ id, action });
      if (action === "accept") {
        await accept(id);
        // The new tracker and its data are rendered on the server.
        window.location.reload();
        return;
      }
      await decline(id);
      toast.success(t("Invitation declined"));
    } catch (err) {
      toast.error(
        errorMessage(
          err,
          action === "accept"
            ? t("Could not accept the invitation")
            : t("Could not decline the invitation"),
        ),
      );
    } finally {
      setPending(null);
    }
  };

  const trigger =
    variant === "header" ? (
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label={label}
        className="relative rounded-full"
        onClick={() => setIsOpen(true)}
      >
        <Bell className="size-5" />
        {count > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-2.5 right-[11px] size-2 rounded-full bg-brand ring-2 ring-background"
          />
        )}
      </Button>
    ) : (
      <button
        type="button"
        aria-label={label}
        onClick={() => setIsOpen(true)}
        className="flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Bell className="size-4 text-muted-foreground" />
        <span className="flex-1 text-left">{t("Invitations")}</span>
        {count > 0 && (
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-soft px-1.5 text-xs font-semibold text-brand-ink tabular-nums">
            {count}
          </span>
        )}
      </button>
    );

  return (
    <>
      {trigger}
      <ResponsiveDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        title={t("Invitations")}
        description={
          count > 0
            ? tn("You are invited to a tracker.", "You are invited to {count} trackers.", count)
            : undefined
        }
      >
        {count === 0 ? (
          <EmptyState
            icon={Mail}
            title={t("No invitations")}
            description={t("When someone shares a tracker with you, it shows up here.")}
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {invitations.map((invitation) => {
              const isBusy = pending?.id === invitation.id;
              return (
                <li
                  key={invitation.id}
                  className="flex flex-col gap-3 rounded-lg border bg-card p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{invitation.trackerName}</p>
                    <p className="text-sm text-muted-foreground">
                      {t("Expires {date}", { date: formatDate(invitation.expiresAt) })}
                    </p>
                  </div>
                  <div className={cn("flex gap-2", "max-sm:[&>*]:flex-1")}>
                    <Button
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => respond(invitation.id, "decline")}
                    >
                      {isBusy && pending?.action === "decline" ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <X />
                      )}
                      {t("Decline")}
                    </Button>
                    <Button disabled={isBusy} onClick={() => respond(invitation.id, "accept")}>
                      {isBusy && pending?.action === "accept" ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <Check />
                      )}
                      {t("Accept")}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </ResponsiveDialog>
    </>
  );
}
