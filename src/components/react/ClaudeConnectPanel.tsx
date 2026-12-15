import { Bot, Check, Copy, KeyRound, Loader2, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useConfirm } from "@/hooks/useConfirm";
import { api, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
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

function CopyField({ label, value }: { label: string; value: string }) {
  const [hasCopied, setHasCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setHasCopied(true);
      setTimeout(() => setHasCopied(false), 2000);
    } catch {
      toast.error("Could not copy. Select the text and copy it by hand.");
    }
  };
  return (
    <div className="space-y-1">
      <Label className="text-muted-foreground text-xs">{label}</Label>
      <div className="flex gap-2">
        <code className="bg-muted flex-1 overflow-x-auto rounded-md px-3 py-2 font-mono text-xs whitespace-nowrap">
          {value}
        </code>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={copy}
          aria-label={`Copy ${label}`}
        >
          {hasCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}

/**
 * Lets the user create and revoke personal access tokens for the MCP endpoint,
 * and shows how to plug one into Claude.
 */
export default function ClaudeConnectPanel({ trackerId, trackerName }: ClaudeConnectPanelProps) {
  const [tokens, setTokens] = useState<ApiToken[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("Claude");
  const [isCreating, setIsCreating] = useState(false);
  const [created, setCreated] = useState<CreatedToken | null>(null);
  const { confirm, dialogProps } = useConfirm();

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const endpoint = `${origin}/api/mcp`;

  const load = useCallback(async () => {
    try {
      setTokens(await api.get<ApiToken[]>("/api/api-tokens"));
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsCreating(true);
    try {
      const result = await api.post<CreatedToken>("/api/api-tokens", { name });
      setCreated(result);
      setTokens((prev) => [result.token, ...prev]);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setIsCreating(false);
    }
  };

  const revoke = async (token: ApiToken) => {
    const ok = await confirm({
      title: "Revoke token?",
      description: `Claude clients using "${token.name}" (${token.prefix}…) will stop working immediately.`,
      confirmLabel: "Revoke",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/api/api-tokens/${token.id}`);
      setTokens((prev) => prev.filter((t) => t.id !== token.id));
      if (created?.token.id === token.id) setCreated(null);
      toast.success("Token revoked");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bot className="h-5 w-5" />
          Connect Claude (MCP)
        </CardTitle>
        <CardDescription>
          Let Claude read and manage this tracker: ask what you spent, add expenses, edit or cancel
          subscriptions. A token acts as you, in the tracker it was created in.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form onSubmit={create} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1">
            <Label htmlFor="token-name">New token for “{trackerName}”</Label>
            <Input
              id="token-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Claude Desktop"
              maxLength={100}
              required
            />
          </div>
          <Button type="submit" disabled={isCreating || !name.trim()} className="gap-2">
            {isCreating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Create token
          </Button>
        </form>

        {created && created.token.trackerId === trackerId && (
          <div
            className="border-primary/40 bg-primary/5 space-y-3 rounded-lg border p-4"
            role="status"
          >
            <p className="text-sm font-medium">
              Copy this now. It will not be shown again; if you lose it, revoke it and make a new
              one.
            </p>
            <CopyField label="Token" value={created.secret} />
            <CopyField
              label="Claude Code"
              value={`claude mcp add --transport http carrot-tracker ${endpoint} --header "Authorization: Bearer ${created.secret}"`}
            />
            <CopyField
              label="claude.ai / Claude Desktop → Settings → Connectors → Add custom connector (URL)"
              value={`${endpoint}/${created.secret}`}
            />
            <p className="text-muted-foreground text-xs">
              The connector URL contains the token, so treat the whole URL like a password.
            </p>
          </div>
        )}

        <div className="space-y-2">
          <h3 className="text-sm font-medium">Your tokens</h3>
          {isLoading ? (
            <div className="text-muted-foreground flex items-center gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </div>
          ) : loadError ? (
            <p className="text-destructive text-sm">{loadError}</p>
          ) : tokens.length === 0 ? (
            <p className="text-muted-foreground text-sm">No tokens yet.</p>
          ) : (
            <ul className="divide-border divide-y rounded-md border">
              {tokens.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <KeyRound className="text-muted-foreground h-4 w-4 shrink-0" />
                      <span className="truncate text-sm font-medium">{t.name}</span>
                      <code className="text-muted-foreground text-xs">{t.prefix}…</code>
                      {t.trackerId !== trackerId && (
                        <Badge variant="outline" className="text-xs">
                          other tracker
                        </Badge>
                      )}
                    </div>
                    <p className="text-muted-foreground text-xs">
                      Created {formatDate(t.created)} ·{" "}
                      {t.lastUsed ? `last used ${formatDate(t.lastUsed)}` : "never used"}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => revoke(t)}
                    aria-label={`Revoke token ${t.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
      <ConfirmDialog {...dialogProps} />
    </Card>
  );
}
