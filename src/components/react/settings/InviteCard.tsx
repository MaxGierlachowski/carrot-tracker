import { useState } from "react";

import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { t } from "@/lib/i18n";

interface InviteCardProps {
  trackerId: string;
  onInvited: () => void;
}

/** Owner only: send an invitation by email. */
export function InviteCard({ trackerId, onInvited }: InviteCardProps) {
  const [email, setEmail] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const submit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const address = email.trim();
    if (!address) return setError(t("Enter an email address."));
    setIsSending(true);
    setError(null);
    setSentTo(null);
    try {
      await api.post(`/api/trackers/${trackerId}/invite`, { email: address });
      setSentTo(address);
      setEmail("");
      emit("invitations-changed");
      onInvited();
    } catch (err) {
      setError(errorMessage(err, t("The invitation could not be sent.")));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <SectionCard
      title={t("Invite someone")}
      description={t("They get an email and can accept from the bell in the sidebar.")}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <Field
          id="invite-email"
          label={t("Email address")}
          error={error}
          hint={sentTo ? t("Invitation sent to {sentTo}.", { sentTo }) : undefined}
          className="flex-1"
        >
          <Input
            id="invite-email"
            type="email"
            autoComplete="off"
            placeholder={t("name@example.com")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error || sentTo ? "invite-email-hint" : undefined}
            disabled={isSending}
          />
        </Field>
        <Button type="submit" disabled={isSending} className="sm:mt-[26px]">
          {isSending ? t("Sending…") : t("Send invite")}
        </Button>
      </form>
    </SectionCard>
  );
}
