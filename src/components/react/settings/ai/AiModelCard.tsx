import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useApi } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api-client";
import { type Message, msg, t } from "@/lib/i18n";
import type { ActiveAi, AiProviderChoice, ModelList, TrackerSettings } from "@/shared/types";

import { CategorizeAllStrip } from "./CategorizeAllStrip";
import { ConnectionTest } from "./ConnectionTest";
import { KeyField } from "./KeyField";
import { ModelCombobox } from "./ModelCombobox";

interface AiModelCardProps {
  trackerId: string;
}

interface Draft {
  provider: AiProviderChoice;
  model: string;
  baseUrl: string;
  /** Empty: keep the stored key. */
  apiKey: string;
  jevModel: string;
  jevApiKey: string;
}

interface FieldError {
  field: "baseUrl" | "apiKey" | "jevApiKey";
  message: string;
}

const providerNames = { litellm: "LiteLLM", jev: "TypeSafe Jev" } as const;
const choices: Array<{ value: AiProviderChoice; label: Message }> = [
  { value: "auto", label: msg("Auto") },
  { value: "litellm", label: msg("LiteLLM") },
  { value: "jev", label: msg("TypeSafe Jev") },
];

const toDraft = (s: TrackerSettings): Draft => ({
  provider: s.aiProvider,
  model: s.aiModel ?? "",
  baseUrl: s.aiBaseUrl ?? "",
  apiKey: "",
  jevModel: s.jevModel ?? "",
  jevApiKey: "",
});

/** Why the form cannot be saved as it is, if it cannot. */
function validate(draft: Draft, saved: TrackerSettings): FieldError | null {
  const url = draft.baseUrl.trim();
  if (url && !/^https:\/\//i.test(url)) {
    return { field: "baseUrl", message: t("A custom base URL must start with https://.") };
  }
  const urlChanged = url !== (saved.aiBaseUrl ?? "");
  if (url && !draft.apiKey && (urlChanged || !saved.hasApiKey)) {
    return {
      field: "apiKey",
      message: t(
        "A custom base URL needs its own API key. The server's key is never sent elsewhere.",
      ),
    };
  }
  const hasJevKey = draft.jevApiKey || saved.hasJevKey || saved.active?.serverDefaults.jev;
  if (draft.provider === "jev" && !hasJevKey) {
    return {
      field: "jevApiKey",
      message: t("TypeSafe Jev needs an API key: the server has none."),
    };
  }
  return null;
}

/** One line on what categorizes right now, and with whose key. */
function ActiveSummary({ active, isEnabled }: { active: ActiveAi; isEnabled: boolean }) {
  if (!active.provider) {
    return (
      <p className="rounded-lg border border-border bg-warning-surface px-3 py-2 text-sm text-foreground">
        {t("No provider can run with these settings. Add an API key below.")}
      </p>
    );
  }
  const source = active.keySource === "tracker" ? t("your key") : t("server default key");
  return (
    <p className="text-sm text-muted-foreground">
      {isEnabled ? t("Active") : t("Would use")}:{" "}
      <span className="font-medium text-foreground">{providerNames[active.provider]}</span>
      {active.model && <> · {active.model}</>} · {source}
      {active.hasFallback && <>. {t("LiteLLM answers when Jev cannot.")}</>}
    </p>
  );
}

function modelHint(list: ModelList | undefined): string {
  if (list?.error)
    return t("Could not list models: {error} You can still type a model id.", {
      error: t(list.error),
    });
  return t("Pick from the list or type any model id.");
}

/** The on/off switch, provider, models, endpoint and keys, and the categorize-all strip. */
export function AiModelCard({ trackerId }: AiModelCardProps) {
  const settings = useApi<TrackerSettings>("/api/tracker-settings");
  const saved = settings.data;
  const [draft, setDraft] = useState<Draft | null>(null);
  const showsJev = draft?.provider !== "litellm";
  const litellmModels = useApi<ModelList>("/api/models", { params: { provider: "litellm" } });
  const jevModels = useApi<ModelList>(saved && showsJev ? "/api/models" : null, {
    params: { provider: "jev" },
  });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<FieldError | null>(null);

  useEffect(() => {
    if (saved) setDraft(toDraft(saved));
  }, [saved]);

  const update = (patch: Partial<Draft>) => {
    setDraft((d) => d && { ...d, ...patch });
    setError(null);
    setFieldError(null);
  };

  const persist = async (body: Record<string, unknown>, success: string) => {
    setIsSaving(true);
    try {
      settings.setData(await api.patch<TrackerSettings>("/api/tracker-settings", body));
      toast.success(success);
      void litellmModels.refetch();
      if (showsJev) void jevModels.refetch();
      return true;
    } catch (err) {
      setError(errorMessage(err, t("The AI settings were not saved.")));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const save = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!saved || !draft) return;
    const problem = validate(draft, saved);
    if (problem) return setFieldError(problem);
    await persist(
      {
        aiProvider: draft.provider,
        aiModel: draft.model.trim() || null,
        aiBaseUrl: draft.baseUrl.trim() || null,
        jevModel: draft.jevModel.trim() || null,
        ...(draft.apiKey.trim() ? { aiApiKey: draft.apiKey.trim() } : {}),
        ...(draft.jevApiKey.trim() ? { jevApiKey: draft.jevApiKey.trim() } : {}),
      },
      t("AI settings saved"),
    );
  };

  const toggle = (enabled: boolean) =>
    void persist(
      { aiEnabled: enabled },
      enabled ? t("AI categorization on") : t("AI categorization off"),
    );

  const errorFor = (field: FieldError["field"]) =>
    fieldError?.field === field ? fieldError.message : undefined;

  const defaults = saved?.active?.serverDefaults;
  const fallbackRole = draft?.provider === "litellm" ? null : t("Fallback for Jev");

  return (
    <SectionCard
      title={t("AI categorization")}
      description={t("New bookings without a category get one from the provider below.")}
      action={
        <Switch
          checked={saved?.aiEnabled ?? false}
          disabled={!saved || isSaving}
          onCheckedChange={toggle}
          aria-label={t("Enable AI categorization")}
        />
      }
    >
      {settings.isLoading ? (
        <LoadingSkeleton variant="text" count={3} label={t("Loading AI settings")} />
      ) : settings.error || !saved || !draft ? (
        <ErrorState message={settings.error ?? t("Not loaded")} onRetry={settings.refetch} />
      ) : (
        <div className="flex flex-col gap-5">
          {saved.active && <ActiveSummary active={saved.active} isEnabled={saved.aiEnabled} />}
          <form onSubmit={save} noValidate className="flex flex-col gap-5">
            <div className="grid gap-1.5">
              <Label id="ai-provider-label" className="text-sm font-medium">
                {t("Provider")}
              </Label>
              <ToggleGroup
                type="single"
                value={draft.provider}
                onValueChange={(v) => v && update({ provider: v as AiProviderChoice })}
                aria-labelledby="ai-provider-label"
                aria-describedby="ai-provider-hint"
                className="w-full sm:w-fit"
              >
                {choices.map((c) => (
                  <ToggleGroupItem key={c.value} value={c.value}>
                    {t(c.label)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <p id="ai-provider-hint" className="text-xs text-muted-foreground">
                {t(
                  "Auto uses TypeSafe Jev when a Jev key is set (yours or the server's), otherwise LiteLLM. With Jev, LiteLLM answers the rows Jev cannot.",
                )}
              </p>
            </div>

            {showsJev && (
              <fieldset className="grid gap-4 rounded-lg border border-border p-4">
                <legend className="px-1 text-sm font-semibold">TypeSafe Jev</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="jev-model" label={t("Model")} hint={modelHint(jevModels.data)}>
                    <ModelCombobox
                      id="jev-model"
                      value={draft.jevModel}
                      models={jevModels.data?.models ?? []}
                      isLoading={jevModels.isLoading}
                      defaultLabel={t("Server default ({model})", {
                        model: defaults?.jevModel ?? "jev-latest",
                      })}
                      ariaDescribedBy="jev-model-hint"
                      onChange={(jevModel) => update({ jevModel })}
                      onRefresh={() => void jevModels.refetch()}
                    />
                  </Field>
                  <KeyField
                    id="jev-key"
                    label={t("Jev API key")}
                    value={draft.jevApiKey}
                    onChange={(jevApiKey) => update({ jevApiKey })}
                    storedHint={saved.jevKeyHint}
                    fallback={
                      defaults?.jev ? t("the server's key is used") : t("the server has none")
                    }
                    error={errorFor("jevApiKey")}
                    isBusy={isSaving}
                    onRemove={() => void persist({ removeJevKey: true }, t("Jev key removed"))}
                  />
                </div>
                <ConnectionTest
                  provider="jev"
                  draft={() => ({ apiKey: draft.jevApiKey, model: draft.jevModel })}
                />
              </fieldset>
            )}

            <fieldset className="grid gap-4 rounded-lg border border-border p-4">
              <legend className="px-1 text-sm font-semibold">
                LiteLLM
                {fallbackRole && (
                  <span className="font-normal text-muted-foreground"> · {fallbackRole}</span>
                )}
              </legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="ai-model" label={t("Model")} hint={modelHint(litellmModels.data)}>
                  <ModelCombobox
                    id="ai-model"
                    value={draft.model}
                    models={litellmModels.data?.models ?? []}
                    isLoading={litellmModels.isLoading}
                    defaultLabel={
                      defaults?.litellmModel
                        ? t("Server default ({model})", {
                            model: defaults.litellmModel,
                          })
                        : t("Server default")
                    }
                    ariaDescribedBy="ai-model-hint"
                    onChange={(model) => update({ model })}
                    onRefresh={() => void litellmModels.refetch()}
                  />
                </Field>
                <KeyField
                  id="ai-key"
                  label={t("LiteLLM API key")}
                  value={draft.apiKey}
                  onChange={(apiKey) => update({ apiKey })}
                  storedHint={saved.apiKeyHint}
                  fallback={
                    defaults?.litellm
                      ? t("the server's key is used with the server's base URL")
                      : t("the server has none")
                  }
                  error={errorFor("apiKey")}
                  isBusy={isSaving}
                  onRemove={() => void persist({ removeApiKey: true }, t("LiteLLM key removed"))}
                />
                <Field
                  id="ai-base-url"
                  label={t("Base URL (optional)")}
                  className="sm:col-span-2"
                  hint={t(
                    "An OpenAI-compatible endpoint over https, e.g. https://litellm.example.org/v1. Empty: the server's own.",
                  )}
                  error={errorFor("baseUrl")}
                >
                  <Input
                    id="ai-base-url"
                    type="url"
                    inputMode="url"
                    placeholder={t("Server default")}
                    value={draft.baseUrl}
                    onChange={(e) => update({ baseUrl: e.target.value })}
                    aria-describedby="ai-base-url-hint"
                    aria-invalid={errorFor("baseUrl") ? true : undefined}
                  />
                </Field>
              </div>
              <ConnectionTest
                provider="litellm"
                draft={() => ({ apiKey: draft.apiKey, model: draft.model, baseUrl: draft.baseUrl })}
              />
            </fieldset>

            {error && (
              <p role="alert" className="text-sm font-medium text-destructive">
                {error}
              </p>
            )}
            <div className="flex justify-end">
              <Button type="submit" disabled={isSaving}>
                {isSaving ? t("Saving…") : t("Save AI settings")}
              </Button>
            </div>
          </form>
          <CategorizeAllStrip trackerId={trackerId} isAiEnabled={saved.aiEnabled} />
        </div>
      )}
    </SectionCard>
  );
}
