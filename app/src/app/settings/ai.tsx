import { type Message, msg, t } from "@/lib/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { accuracyLine, aiStats, describeCategorizeAll } from "@/lib/categoryActions";
import type {
  AiProviderChoice,
  CategorizeAllResponse,
  CategoryRule,
  ConnectionTest,
  ModelList,
  TrackerSettings,
} from "@/shared/types";

import { ChipPicker } from "~/components/ChipPicker";
import { Divider, ListRow } from "~/components/ListRow";
import { OpenGroups } from "~/components/OpenGroups";
import { Page } from "~/components/Page";
import { ErrorState, LoadingRows } from "~/components/States";
import { Button } from "~/components/ui/button";
import { Card, CardHeader } from "~/components/ui/card";
import { Field, Input } from "~/components/ui/input";
import { Segmented } from "~/components/ui/segmented";
import { Switch } from "~/components/ui/switch";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { confirm, notify, notifyError } from "~/lib/feedback";
import { useCurrentTracker } from "~/lib/queries";
import { invalidateMoney } from "~/lib/queryClient";
import { useDescribeCategory } from "~/lib/useDescribeCategory";

const providers: { value: AiProviderChoice; label: Message }[] = [
  { value: "auto", label: msg("Automatic") },
  { value: "jev", label: msg("Jev") },
  { value: "litellm", label: msg("LiteLLM") },
];

const providerNames = { jev: "Jev", litellm: "LiteLLM" };

/** Settings · AI categorization (owner): provider, model, prompt, running it, learned rules. */
export default function AiSettings() {
  const describe = useDescribeCategory();
  const settings = useQuery({
    queryKey: ["tracker-settings"],
    queryFn: () => api.get<TrackerSettings>("/api/tracker-settings"),
  });
  const rules = useQuery({
    queryKey: ["ai-rules"],
    queryFn: () => api.get<CategoryRule[]>("/api/ai/rules"),
  });

  const { tracker } = useCurrentTracker();
  const stats = useQuery({
    queryKey: ["ai-stats", tracker?.id],
    queryFn: () => aiStats(api, tracker!.id),
    enabled: Boolean(tracker),
  });
  const [test, setTest] = useState<ConnectionTest | null>(null);
  const patch = usePatchSettings();

  const runTest = useMutation({
    mutationFn: () =>
      api.post<ConnectionTest>("/api/ai/test-connection", {
        provider: settings.data?.active?.provider ?? "litellm",
      }),
    onSuccess: setTest,
    onError: (err) => notifyError(err),
  });

  const categorize = useMutation({
    mutationFn: (fresh: boolean) =>
      api.post<CategorizeAllResponse>("/api/ai/categorize-all", { fresh }),
    onSuccess: (r) => {
      notify(describeCategorizeAll(r));
      invalidateMoney();
      stats.refetch();
    },
    onError: (err) => notifyError(err),
  });

  const startFresh = async () => {
    const ok = await confirm({
      title: t("Start fresh?"),
      message: t(
        "Every automatic category is decided again, including ones you confirmed earlier. Your own rules stay.",
      ),
      confirmLabel: t("Start fresh"),
      isDestructive: true,
    });
    if (ok) categorize.mutate(true);
  };

  const removeRule = async (rule: CategoryRule) => {
    try {
      await api.delete(`/api/ai/rules/${rule.id}`);
      rules.refetch();
    } catch (err) {
      notifyError(err);
    }
  };

  if (settings.isLoading) return <LoadingRows />;
  if (settings.error || !settings.data) {
    return <ErrorState error={settings.error} onRetry={() => settings.refetch()} />;
  }
  const s = settings.data;
  const active = s.active;
  return (
    <Page
      onRefresh={() => {
        settings.refetch();
        rules.refetch();
      }}
      isRefreshing={settings.isRefetching}
    >
      <Card className="gap-3 p-4">
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-1">
            <Text className="text-base font-semibold">{t("Categorize with AI")}</Text>
            <Text variant="caption">
              {active?.provider
                ? `${providerNames[active.provider]} · ${active.model ?? t("default model")}${active.hasFallback ? ` · ${t("LiteLLM as fallback")}` : ""}`
                : t("No provider can run. Pick Jev or LiteLLM below and add its key.")}
            </Text>
          </View>
          <Switch
            accessibilityLabel={t("Categorize with AI")}
            value={s.aiEnabled}
            onValueChange={(aiEnabled) => patch.mutate({ aiEnabled })}
          />
        </View>
        <Button
          variant="outline"
          size="sm"
          isLoading={runTest.isPending}
          disabled={!active?.provider}
          onPress={() => runTest.mutate()}
        >
          {t("Test connection")}
        </Button>
        {test && (
          <Text className={test.ok ? "text-sm text-income" : "text-sm text-destructive"}>
            {test.ok ? t("Works · {latencyMs} ms", { latencyMs: test.latencyMs }) : test.message}
          </Text>
        )}
      </Card>

      <ModelCard settings={s} />

      <Card>
        <CardHeader
          title={t("Categorize all bookings")}
          description={t("Runs the rules and the AI over every booking you have not confirmed.")}
        />
        <Text className="px-5 pb-3 text-sm">
          {accuracyLine(stats.data) ?? t("No AI categorizations in the last 30 days yet.")}
        </Text>
        <View className="flex-row gap-3 px-5 pb-5">
          <Button
            className="flex-1"
            icon={Sparkles}
            isLoading={categorize.isPending && !categorize.variables}
            disabled={!s.aiEnabled || categorize.isPending}
            onPress={() => categorize.mutate(false)}
          >
            {t("Run now")}
          </Button>
          <Button
            variant="outline"
            className="flex-1"
            isLoading={categorize.isPending && categorize.variables}
            disabled={!s.aiEnabled || categorize.isPending}
            onPress={startFresh}
          >
            {t("Start fresh")}
          </Button>
        </View>
      </Card>

      <OpenGroups />

      <Card className="overflow-hidden">
        <CardHeader
          title={t("Learned rules")}
          description={t("Made when you correct a category. They win over the AI.")}
        />
        {(rules.data ?? []).length === 0 && (
          <Text className="px-5 pb-5 text-sm text-muted-foreground">{t("No rules yet.")}</Text>
        )}
        {(rules.data ?? []).map((rule) => {
          const category = describe(rule.category);
          return (
            <View key={rule.id}>
              <Divider />
              <ListRow
                label={rule.merchantKey}
                description={`${category.emoji} ${category.label}`}
                trailing={
                  <Button
                    variant="ghost"
                    size="icon"
                    icon={Trash2}
                    accessibilityLabel={t("Delete rule for {merchantKey}", {
                      merchantKey: rule.merchantKey,
                    })}
                    onPress={() => removeRule(rule)}
                  />
                }
              />
            </View>
          );
        })}
      </Card>
    </Page>
  );
}

function usePatchSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api.patch<TrackerSettings>("/api/tracker-settings", body),
    onSuccess: (saved) => queryClient.setQueryData(["tracker-settings"], saved),
    onError: (err) => notifyError(err),
  });
}

/** Provider, model, key and extra instructions; saved together. */
function ModelCard({ settings: s }: { settings: TrackerSettings }) {
  const patch = usePatchSettings();
  const active = s.active;
  const [provider, setProvider] = useState<AiProviderChoice>(s.aiProvider);
  const [models, setModels] = useState({ litellm: s.aiModel ?? "", jev: s.jevModel ?? "" });
  const [prompt, setPrompt] = useState(s.aiCustomPrompt ?? "");
  const [apiKey, setApiKey] = useState("");
  const usesJev = provider === "jev";
  const storedKey = usesJev ? s.jevKeyHint : s.apiKeyHint;

  const save = () =>
    patch.mutate(
      {
        aiProvider: provider,
        aiCustomPrompt: prompt.trim() || null,
        aiModel: models.litellm.trim() || null,
        jevModel: models.jev.trim() || null,
        ...(apiKey.trim() ? { [usesJev ? "jevApiKey" : "aiApiKey"]: apiKey.trim() } : {}),
      },
      { onSuccess: () => setApiKey("") },
    );

  return (
    <Card>
      <CardHeader title={t("Model")} description={t("Which AI answers first, and how.")} />
      <View className="gap-4 px-5 pb-5">
        <Segmented
          label={t("Provider")}
          value={provider}
          options={providers}
          onChange={setProvider}
        />
        {provider !== "auto" && (
          <>
            <Field
              label={t("Model")}
              hint={t("Empty uses the server's default ({model}).", {
                model: usesJev
                  ? active?.serverDefaults.jevModel
                  : (active?.serverDefaults.litellmModel ?? t("none")),
              })}
            >
              <Input
                value={usesJev ? models.jev : models.litellm}
                onChangeText={(value) =>
                  setModels({ ...models, [usesJev ? "jev" : "litellm"]: value })
                }
                autoCapitalize="none"
                placeholder={t("Server default")}
              />
              <ModelChips
                provider={usesJev ? "jev" : "litellm"}
                value={usesJev ? models.jev : models.litellm}
                onPick={(value) => setModels({ ...models, [usesJev ? "jev" : "litellm"]: value })}
              />
            </Field>
            <Field
              label={t("API key")}
              hint={
                storedKey
                  ? t("Stored key ends in {storedKey}. Leave empty to keep it.", { storedKey })
                  : t("Empty uses the server's key.")
              }
            >
              <Input
                value={apiKey}
                onChangeText={setApiKey}
                autoCapitalize="none"
                secureTextEntry
                placeholder={storedKey ? `••••${storedKey}` : t("Optional")}
              />
            </Field>
          </>
        )}
        <Field
          label={t("Extra instructions")}
          hint={t("Added to the prompt, e.g. how to file supermarkets.")}
        >
          <Input
            value={prompt}
            onChangeText={setPrompt}
            multiline
            className="h-24 py-2"
            textAlignVertical="top"
            placeholder={t("Optional")}
          />
        </Field>
        <Button isLoading={patch.isPending} onPress={save}>
          {t("Save")}
        </Button>
      </View>
    </Card>
  );
}

interface ModelChipsProps {
  provider: "jev" | "litellm";
  value: string;
  onPick: (model: string) => void;
}

/** The models the provider offers, as the web's model combobox lists them. */
function ModelChips({ provider, value, onPick }: ModelChipsProps) {
  const list = useQuery({
    queryKey: ["models", provider],
    queryFn: () => api.get<ModelList>("/api/models", { provider }),
    staleTime: 5 * 60_000,
  });
  if (list.data?.error) return <Text variant="caption">{list.data.error}</Text>;
  const models = list.data?.models ?? [];
  if (models.length === 0) return null;
  return (
    <ChipPicker
      label={t("Available models")}
      value={value}
      options={models.map((model) => ({ value: model, label: model }))}
      onChange={onPick}
    />
  );
}
