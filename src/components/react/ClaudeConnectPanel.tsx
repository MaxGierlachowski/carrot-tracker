import { Check, Copy, Plug, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { IconTile } from "@/components/react/shared/IconTile";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useApi } from "@/hooks/useApi";
import { useConfirm } from "@/hooks/useConfirm";
import { api, errorMessage } from "@/lib/api-client";
import { formatDate, formatDateTime } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { ApiToken } from "@/shared/types";

interface ClaudeConnectPanelProps {
  /** Tokens are created for this tracker. */
  trackerId: string;
  trackerName: string;
}

interface CreatedToken {
  token: ApiToken;
  secret: string;
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [hasCopied, setHasCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setHasCopied(true);
      setTimeout(() => setHasCopied(false), 2000);
    } catch {
      toast.error(t("Could not copy. Select the text and copy it by hand."));
    }
  };
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs font-medium">{label}</p>
      <div className="flex gap-2">
        <code className="min-w-0 flex-1 overflow-x-auto rounded-md border bg-card px-3 py-2.5 font-mono text-xs whitespace-nowrap">
          {value}
        </code>
        <Button variant="outline" onClick={copy} aria-label={t("Copy {label}", { label })}>
          {hasCopied ? <Check /> : <Copy />}
          <span className="max-sm:sr-only">{hasCopied ? t("Copied") : t("Copy")}</span>
        </Button>
      </div>
    </div>
  );
}

/** Settings · Connect Claude (MCP): personal access tokens for the MCP endpoint. */
export default function ClaudeConnectPanel({ trackerId, trackerName }: ClaudeConnectPanelProps) {
  const { data, error, isLoading, refetch, setData } = useApi<ApiToken[]>("/api/api-tokens");
  const { confirm, dialogProps } = useConfirm();
  const [isNaming, setIsNaming] = useState(false);
  const [name, setName] = useState("Claude Desktop");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedToken | null>(null);
  const tokens = data ?? [];
  const endpoint = `${typeof window === "undefined" ? "" : window.location.origin}/api/mcp`;

  const create = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsCreating(true);
    setCreateError(null);
    try {
      const result = await api.post<CreatedToken>("/api/api-tokens", { name: name.trim() });
      setCreated(result);
      setData((prev) => [result.token, ...(prev ?? [])]);
      setIsNaming(false);
    } catch (err) {
      setCreateError(errorMessage(err, t("The token could not be created.")));
    } finally {
      setIsCreating(false);
    }
  };

  const revoke = async (token: ApiToken) => {
    const ok = await confirm({
      title: t("Revoke “{name}”?", { name: token.name }),
      description: t("Claude clients using it ({prefix}…) stop working right away.", {
        prefix: token.prefix,
      }),
      confirmLabel: t("Revoke"),
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/api/api-tokens/${token.id}`);
      setData((prev) => (prev ?? []).filter((token) => token.id !== token.id));
      if (created?.token.id === token.id) setCreated(null);
      toast.success(t("Token revoked"));
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <SectionCard
      flush
      title={t("Connect Claude (MCP)")}
      description={t(
        "Let Claude read and add bookings in {trackerName}. Each token acts as you and can be revoked any time.",
        { trackerName },
      )}
      contentClassName="[&>ul>li:first-child]:border-t-0"
      action={
        <Button onClick={() => setIsNaming(true)}>
          <Plus aria-hidden="true" />
          {t("New token")}
        </Button>
      }
    >
      {created && created.token.trackerId === trackerId && (
        <div
          role="status"
          className="mx-5 my-4 flex flex-col gap-3 rounded-lg border-2 border-income bg-income-soft p-3.5 text-sm"
        >
          <p className="font-semibold">{t("Token created. Copy it now, it is shown only once.")}</p>
          <CopyRow label={t("Token")} value={created.secret} />
          <CopyRow
            label={t("claude.ai or Claude Desktop: custom connector URL")}
            value={`${endpoint}/${created.secret}`}
          />
          <CopyRow
            label="Claude Code"
            value={`claude mcp add --transport http carrot-tracker ${endpoint} --header "Authorization: Bearer ${created.secret}"`}
          />
          <p className="text-xs text-muted-foreground">
            {t("The connector URL contains the token: treat the whole URL like a password.")}
          </p>
        </div>
      )}

      {isLoading ? (
        <LoadingSkeleton count={2} label={t("Loading tokens")} />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} className="m-4" />
      ) : tokens.length === 0 ? (
        <EmptyState
          icon={Plug}
          iconKind="ai"
          title={t("No tokens yet")}
          description={t("Create one to connect Claude Desktop, claude.ai or Claude Code.")}
        />
      ) : (
        <ul>
          {tokens.map((token) => (
            <li
              key={token.id}
              className="flex min-h-[60px] items-center gap-3 border-t px-5 py-2 text-sm"
            >
              <IconTile icon={Plug} kind="ai" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2">
                  <span className="truncate font-medium">{token.name}</span>
                  {token.trackerId !== trackerId && (
                    <Badge variant="outline">{t("Other tracker")}</Badge>
                  )}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {t("Created {date} · {detail}", {
                    date: formatDate(token.created),
                    detail: token.lastUsed
                      ? t("last used {date}", { date: formatDateTime(token.lastUsed) })
                      : t("never used"),
                  })}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => revoke(token)}
                aria-label={t("Revoke {name}", { name: token.name })}
              >
                {t("Revoke")}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <ResponsiveDialog
        open={isNaming}
        onOpenChange={setIsNaming}
        title={t("New token")}
        description={t("The token works in {trackerName}. Name it after the client that uses it.", {
          trackerName,
        })}
      >
        <form onSubmit={create} className="flex flex-col gap-4">
          <Field id="token-name" label={t("Name")} error={createError}>
            <Input
              id="token-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              aria-invalid={createError ? true : undefined}
              aria-describedby={createError ? "token-name-hint" : undefined}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setIsNaming(false)}>
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={isCreating || !name.trim()}>
              {isCreating ? t("Creating…") : t("Create token")}
            </Button>
          </div>
        </form>
      </ResponsiveDialog>
      <ConfirmDialog {...dialogProps} />
    </SectionCard>
  );
}
