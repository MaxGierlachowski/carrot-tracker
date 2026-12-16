import { Eye, EyeOff } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useApi } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import type { TrackerSettings } from "@/shared/types";

import { CategorizeAllStrip } from "./CategorizeAllStrip";
import { ModelCombobox } from "./ModelCombobox";

interface AiModelCardProps {
  trackerId: string;
}

interface Draft {
  model: string;
  baseUrl: string;
  /** Empty: keep the stored key. */
  apiKey: string;
}

interface FieldError {
  field: "baseUrl" | "apiKey";
  message: string;
}

/** Why the base URL and key cannot be saved as they are, if they cannot. */
function validate(draft: Draft, saved: TrackerSettings): FieldError | null {
  const url = draft.baseUrl.trim();
  if (!url) return null;
  if (!/^https:\/\//i.test(url)) {
    return { field: "baseUrl", message: "A custom base URL must start with https://." };
  }
  const urlChanged = url !== (saved.aiBaseUrl ?? "");
  if (!draft.apiKey && (urlChanged || !saved.hasApiKey)) {
    return {
      field: "apiKey",
      message: "A custom base URL needs its own API key. The server's key is never sent elsewhere.",
    };
  }
  return null;
}

/** The on/off switch, model, endpoint and key, and the accuracy strip. */
export function AiModelCard({ trackerId }: AiModelCardProps) {
  const settings = useApi<TrackerSettings>("/api/tracker-settings");
  const models = useApi<string[]>("/api/models");
  const saved = settings.data;
  const [draft, setDraft] = useState<Draft>({ model: "", baseUrl: "", apiKey: "" });
  const [isKeyShown, setIsKeyShown] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<FieldError | null>(null);

  useEffect(() => {
    if (saved) setDraft({ model: saved.aiModel ?? "", baseUrl: saved.aiBaseUrl ?? "", apiKey: "" });
  }, [saved]);

  const update = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setError(null);
    setFieldError(null);
  };

  const persist = async (body: Record<string, unknown>, success: string) => {
    setIsSaving(true);
    try {
      settings.setData(await api.patch<TrackerSettings>("/api/tracker-settings", body));
      toast.success(success);
      return true;
    } catch (err) {
      setError(errorMessage(err, "The AI settings were not saved."));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const save = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!saved) return;
    const problem = validate(draft, saved);
    if (problem) return setFieldError(problem);
    const ok = await persist(
      {
        aiModel: draft.model.trim() || null,
        aiBaseUrl: draft.baseUrl.trim() || null,
        ...(draft.apiKey ? { aiApiKey: draft.apiKey } : {}),
      },
      "AI settings saved",
    );
    if (ok) {
      setIsKeyShown(false);
      void models.refetch();
    }
  };

  const toggle = (enabled: boolean) =>
    void persist(
      { aiEnabled: enabled },
      enabled ? "AI categorization on" : "AI categorization off",
    );

  const keyError = fieldError?.field === "apiKey" ? fieldError.message : undefined;
  const urlError = fieldError?.field === "baseUrl" ? fieldError.message : undefined;

  return (
    <SectionCard
      title="AI categorization"
      description="New bookings without a category get one from the model below."
      action={
        <Switch
          checked={saved?.aiEnabled ?? false}
          disabled={!saved || isSaving}
          onCheckedChange={toggle}
          aria-label="Enable AI categorization"
        />
      }
    >
      {settings.isLoading ? (
        <LoadingSkeleton variant="text" count={3} label="Loading AI settings" />
      ) : settings.error || !saved ? (
        <ErrorState message={settings.error ?? "Not loaded"} onRetry={settings.refetch} />
      ) : (
        <div className="flex flex-col gap-4">
          {saved.aiProvider === "jev" && (
            <p className="text-sm text-muted-foreground">
              Provider: Jev (TypeSafe). The model below only answers when Jev does not.
            </p>
          )}
          <form onSubmit={save} noValidate className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="ai-model"
                label="Model"
                hint="Leave on the server default unless you need another."
              >
                <ModelCombobox
                  id="ai-model"
                  value={draft.model}
                  models={models.data ?? []}
                  isLoading={models.isLoading}
                  onChange={(model) => update({ model })}
                  onRefresh={() => void models.refetch()}
                />
              </Field>
              <Field
                id="ai-key"
                label="API key"
                hint="Stored server-side, never sent to the browser."
                error={keyError}
              >
                <div className="relative">
                  <Input
                    id="ai-key"
                    type={isKeyShown ? "text" : "password"}
                    autoComplete="off"
                    placeholder={saved.hasApiKey ? "•••••••••••• (stored)" : "Server default"}
                    value={draft.apiKey}
                    onChange={(e) => update({ apiKey: e.target.value })}
                    aria-describedby="ai-key-hint"
                    aria-invalid={keyError ? true : undefined}
                    className={cn("pr-12", draft.apiKey && "font-mono")}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute top-0 right-0 max-sm:size-11"
                    onClick={() => setIsKeyShown((v) => !v)}
                    aria-label={isKeyShown ? "Hide API key" : "Show API key"}
                  >
                    {isKeyShown ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </Field>
              <Field
                id="ai-base-url"
                label="Base URL (optional)"
                className="sm:col-span-2"
                hint="An OpenAI-compatible endpoint over https, e.g. https://litellm.example.org/v1. Empty: the server's own."
                error={urlError}
              >
                <Input
                  id="ai-base-url"
                  type="url"
                  inputMode="url"
                  placeholder="Server default"
                  value={draft.baseUrl}
                  onChange={(e) => update({ baseUrl: e.target.value })}
                  aria-describedby="ai-base-url-hint"
                  aria-invalid={urlError ? true : undefined}
                />
              </Field>
            </div>
            {error && (
              <p role="alert" className="text-sm font-medium text-destructive">
                {error}
              </p>
            )}
            <div className="flex justify-end">
              <Button type="submit" disabled={isSaving}>
                {isSaving ? "Saving…" : "Save model settings"}
              </Button>
            </div>
          </form>
          <CategorizeAllStrip trackerId={trackerId} />
        </div>
      )}
    </SectionCard>
  );
}
