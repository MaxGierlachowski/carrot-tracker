import { Send } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { PageHeader } from "@/components/react/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useApi } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import { t } from "@/lib/i18n";
import {
  sendSupportMessage,
  supportGreeting,
  supportIntro,
  supportMaxLength,
  supportPollMs,
} from "@/lib/support";
import { cn } from "@/lib/utils";
import type { SupportMessage } from "@/shared/types";

interface BubbleProps {
  text: string;
  isFromTeam: boolean;
  /** Who and when, below the text. */
  caption: string;
}

function Bubble({ text, isFromTeam, caption }: BubbleProps) {
  return (
    <li className={cn("flex max-w-[85%] flex-col gap-1", !isFromTeam && "items-end self-end")}>
      <p
        className={cn(
          "rounded-xl px-4 py-2.5 text-sm break-words whitespace-pre-wrap",
          isFromTeam
            ? "rounded-bl-sm bg-muted"
            : "rounded-br-sm bg-primary text-primary-foreground",
        )}
      >
        {text}
      </p>
      <span className="text-xs text-muted-foreground">{caption}</span>
    </li>
  );
}

/** The chat with support: the user's messages on the right, answers on the left. */
export default function SupportChat() {
  const { data, error, isLoading, refetch, setData } = useApi<SupportMessage[]>(
    "/api/support/messages",
    { pollMs: supportPollMs },
  );
  const [text, setText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  const messages = data ?? [];
  useEffect(() => {
    if (messages.length) end.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!text.trim() || isSending) return;
    setIsSending(true);
    setSendError(null);
    try {
      setData(await sendSupportMessage(api, text));
      setText("");
    } catch (err) {
      setSendError(errorMessage(err));
    } finally {
      setIsSending(false);
    }
  };

  const sendOnEnter = (event: KeyboardEvent) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("Support")} description={t(supportIntro)} />
      <section
        aria-label={t("Chat with support")}
        className="flex flex-col rounded-xl border bg-card"
      >
        {error && !data ? (
          <ErrorState message={error} onRetry={() => void refetch()} />
        ) : (
          <ol
            aria-live="polite"
            aria-busy={isLoading}
            className="flex max-h-[60dvh] min-h-64 flex-col gap-4 overflow-y-auto p-5"
          >
            <Bubble text={t(supportGreeting)} isFromTeam caption="Carrot Tracker" />
            {messages.map((m) => (
              <Bubble
                key={m.id}
                text={m.text}
                isFromTeam={m.isFromTeam}
                caption={[m.author, formatDateTime(m.sentAt)].filter(Boolean).join(" · ")}
              />
            ))}
            <div ref={end} />
          </ol>
        )}
        <form onSubmit={send} className="flex flex-col gap-2 border-t p-4">
          {sendError && (
            <p role="alert" className="text-sm text-destructive">
              {sendError}
            </p>
          )}
          <div className="flex items-end gap-2">
            <Textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={sendOnEnter}
              maxLength={supportMaxLength}
              rows={1}
              aria-label={t("Message")}
              placeholder={t("Write a message")}
              className="max-h-40 min-h-11"
            />
            <Button
              type="submit"
              size="icon"
              aria-label={t("Send")}
              disabled={!text.trim() || isSending}
            >
              <Send />
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
