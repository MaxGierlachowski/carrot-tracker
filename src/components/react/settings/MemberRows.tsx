import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate, parseApiDate } from "@/lib/format";
import { t } from "@/lib/i18n";
import { relativeDay } from "@/lib/relativeDay";
import { cn } from "@/lib/utils";
import type { Invitation, TrackerMember } from "@/shared/types";

function Avatar({ label, tone }: { label: string; tone: "brand" | "muted" | "pending" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
        tone === "brand" && "bg-brand-soft text-brand-ink",
        tone === "muted" && "bg-muted",
        tone === "pending" && "border border-dashed border-input",
      )}
    >
      {label}
    </span>
  );
}

const rowClass = "flex min-h-16 flex-wrap items-center gap-3 border-t px-5 py-3 text-sm";

interface MemberRowProps {
  member: TrackerMember;
  isSelf: boolean;
  canRemove: boolean;
  onRemove: () => void;
}

export function MemberRow({ member, isSelf, canRemove, onRemove }: MemberRowProps) {
  const name = member.name?.trim() || member.email;
  const joined = formatDate(member.joined);
  return (
    <li className={rowClass}>
      <Avatar label={name.charAt(0).toUpperCase()} tone={isSelf ? "brand" : "muted"} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {name}
          {isSelf && ` (${t("you")})`}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {member.name?.trim() ? `${member.email} · ` : ""}
          {joined && t("joined {date}", { date: joined })}
        </p>
      </div>
      <Badge variant={member.role === "owner" ? "brand" : "neutral"}>
        {member.role === "owner" ? t("Owner") : t("Member")}
      </Badge>
      {canRemove && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onRemove}
          aria-label={t("Remove {name}", { name })}
        >
          {t("Remove")}
        </Button>
      )}
    </li>
  );
}

interface InvitationRowProps {
  invitation: Invitation;
  isResending: boolean;
  /** The last resend's error, e.g. "too soon". */
  error?: string;
  onResend: () => void;
  onRevoke: () => void;
}

export function InvitationRow({
  invitation,
  isResending,
  error,
  onResend,
  onRevoke,
}: InvitationRowProps) {
  const isExpired = parseApiDate(invitation.expiresAt) < new Date();
  const sent = relativeDay(invitation.lastSentAt);
  const errorId = `invite-${invitation.id}-error`;
  return (
    <li className={rowClass}>
      <Avatar label="?" tone="pending" />
      <div className="min-w-0 flex-1 basis-48">
        <p className="truncate font-medium">{invitation.invitedEmail}</p>
        <p className="truncate text-xs text-muted-foreground">
          {isExpired
            ? t("Expired {date}, resend to renew it", { date: formatDate(invitation.expiresAt) })
            : sent
              ? t("Invited {date}, not accepted yet", { date: sent })
              : t("Invited, not accepted yet")}
        </p>
        {error && (
          <p id={errorId} role="alert" className="mt-1 text-xs font-medium text-destructive">
            {error}
          </p>
        )}
      </div>
      <div className="ml-auto flex items-center gap-1">
        <Badge variant={isExpired ? "outline" : "warning"} className="mr-1">
          {isExpired ? t("Expired") : t("Pending")}
        </Badge>
        <Button
          variant="ghost"
          size="sm"
          onClick={onResend}
          disabled={isResending}
          aria-label={t("Resend invitation to {email}", {
            email: invitation.invitedEmail,
          })}
          aria-describedby={error ? errorId : undefined}
        >
          {isResending ? t("Sending…") : t("Resend")}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onRevoke}
          aria-label={t("Revoke invitation to {email}", {
            email: invitation.invitedEmail,
          })}
        >
          {t("Revoke")}
        </Button>
      </div>
    </li>
  );
}
