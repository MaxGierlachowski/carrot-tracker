import { type Message, msg, t } from "@/lib/i18n";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { Check, FileUp } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import type { ColumnMapping } from "@/lib/parsers/types";
import {
  countByResult,
  defaultSelection,
  type ImportOutcome,
  isMappingComplete,
  mappingFields,
  type ReviewRow,
  type RowResult,
  saveImport,
  toReviewRows,
  type UploadResponse,
} from "@/lib/statementImport";

import { Amount } from "~/components/Amount";
import { ChipPicker } from "~/components/ChipPicker";
import { IconTile } from "~/components/IconTile";
import { Page } from "~/components/Page";
import { Button } from "~/components/ui/button";
import { Card, CardHeader } from "~/components/ui/card";
import { Field } from "~/components/ui/input";
import { Icon } from "~/components/ui/icon";
import { Text } from "~/components/ui/text";
import { track } from "~/lib/analytics";
import { api } from "~/lib/api";
import { notifyError } from "~/lib/feedback";
import { session } from "~/lib/session";
import { invalidateMoney } from "~/lib/queryClient";
import { useAccounts } from "~/lib/queries";
import { useDescribeCategory } from "~/lib/useDescribeCategory";
import { cn } from "~/lib/utils";

type PickedFile = DocumentPicker.DocumentPickerAsset;

type Phase =
  | { step: "pick" }
  | { step: "map"; file: PickedFile; response: UploadResponse }
  | { step: "review"; rows: ReviewRow[] }
  | { step: "done"; outcome: ImportOutcome };

const resultLabels: Record<RowResult, Message> = {
  new: msg("New"),
  match: msg("Matches existing"),
  series: msg("Series payment"),
  duplicate: msg("Already imported"),
};

function upload(file: PickedFile, accountId: string, mapping?: ColumnMapping) {
  const form = new FormData();
  // React Native's FormData takes a file as { uri, name, type }.
  form.append("file", {
    uri: file.uri,
    name: file.name,
    type: file.mimeType ?? "text/csv",
  } as unknown as Blob);
  if (mapping) form.append("columnMapping", JSON.stringify(mapping));
  if (accountId) form.append("accountId", accountId);
  return api.upload<UploadResponse>("/api/statements/upload", form);
}

/** Import a bank statement (CSV): pick, check what each row does, import. */
export default function ImportStatement() {
  const { data: accounts } = useAccounts();
  const [accountId, setAccountId] = useState("");
  const [phase, setPhase] = useState<Phase>({ step: "pick" });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [isBusy, setIsBusy] = useState(false);

  const read = async (file: PickedFile, mapping?: ColumnMapping) => {
    setIsBusy(true);
    try {
      const response = await upload(file, accountId, mapping);
      if (response.requiresMapping) {
        setPhase({ step: "map", file, response });
      } else {
        const rows = toReviewRows(response);
        setSelected(defaultSelection(rows));
        setPhase({ step: "review", rows });
      }
    } catch (err) {
      notifyError(err, t("Could not read the file"));
    } finally {
      setIsBusy(false);
    }
  };

  const pick = async () => {
    // The demo answers with its own statement, whatever is sent.
    if (session.isDemo()) return read({ name: "demo.csv", uri: "", lastModified: 0 });
    const result = await DocumentPicker.getDocumentAsync({
      type: ["text/csv", "text/comma-separated-values", "text/plain", "application/vnd.ms-excel"],
      copyToCacheDirectory: true,
    });
    if (!result.canceled && result.assets[0]) await read(result.assets[0]);
  };

  const save = async (rows: ReviewRow[]) => {
    setIsBusy(true);
    try {
      const outcome = await saveImport(
        api,
        rows.filter((r) => selected.has(r.key)),
        accountId,
      );
      track("statement_imported");
      invalidateMoney();
      setPhase({ step: "done", outcome });
    } catch (err) {
      notifyError(err, t("Could not import"));
    } finally {
      setIsBusy(false);
    }
  };

  if (phase.step === "map") {
    return (
      <Mapping
        headers={phase.response.headers ?? []}
        initial={phase.response.detectedMapping}
        isBusy={isBusy}
        onBack={() => setPhase({ step: "pick" })}
        onContinue={(mapping) => read(phase.file, mapping)}
      />
    );
  }

  if (phase.step === "review") {
    return (
      <Review
        rows={phase.rows}
        selected={selected}
        onSelectedChange={setSelected}
        isBusy={isBusy}
        onBack={() => setPhase({ step: "pick" })}
        onImport={() => save(phase.rows)}
      />
    );
  }

  if (phase.step === "done") {
    const { created, merged, skipped } = phase.outcome;
    return (
      <Page>
        <Card className="items-center gap-3 p-6">
          <IconTile icon={Check} tone="income" size="lg" />
          <Text variant="heading">{t("Import finished")}</Text>
          <Text className="text-center text-sm text-muted-foreground">
            {[
              t("{created} added", { created }),
              t("{merged} merged into existing bookings", { merged }),
              ...(skipped ? [t("{skipped} already in the account, skipped", { skipped })] : []),
            ].join(", ")}
          </Text>
        </Card>
        <Button onPress={() => router.replace("/(tabs)/transactions")}>
          {t("View transactions")}
        </Button>
        <Button variant="outline" onPress={() => setPhase({ step: "pick" })}>
          {t("Import another file")}
        </Button>
      </Page>
    );
  }

  return (
    <Page>
      <Card>
        <CardHeader
          title={t("Import a statement")}
          description={t(
            "A CSV export from your bank. Nothing is saved until you have checked the rows.",
          )}
        />
        <View className="gap-4 px-5 pb-5">
          <Field
            label={t("Account")}
            hint={t("Rows are added to this account and matched against it.")}
          >
            <ChipPicker
              wrap
              label={t("Account")}
              value={accountId}
              options={[
                { value: "", label: t("No account") },
                ...(accounts ?? []).map((a) => ({ value: a.id, label: a.name })),
              ]}
              onChange={setAccountId}
            />
          </Field>
          <Button icon={FileUp} isLoading={isBusy} onPress={pick}>
            {session.isDemo() ? t("Use the sample statement") : t("Choose CSV file")}
          </Button>
        </View>
      </Card>
    </Page>
  );
}

interface MappingProps {
  headers: string[];
  initial?: Partial<ColumnMapping>;
  isBusy: boolean;
  onBack: () => void;
  onContinue: (mapping: ColumnMapping) => void;
}

/** The columns could not be detected: pick each one by hand. */
function Mapping({ headers, initial, isBusy, onBack, onContinue }: MappingProps) {
  const [mapping, setMapping] = useState<Partial<ColumnMapping>>(initial ?? {});
  const options = [
    { value: "", label: t("Not in file") },
    ...headers.map((h) => ({ value: h, label: h })),
  ];

  return (
    <Page>
      <Card>
        <CardHeader
          title={t("Which column is which?")}
          description={t("The columns of this file could not be recognised. Pick them once.")}
        />
        <View className="gap-4 px-5 pb-5">
          {mappingFields.map((field) => (
            <Field key={field.key} label={t(field.label)} hint={field.hint && t(field.hint)}>
              <ChipPicker
                wrap
                label={t(field.label)}
                value={mapping[field.key] ?? ""}
                options={options}
                onChange={(value) => setMapping({ ...mapping, [field.key]: value || undefined })}
              />
            </Field>
          ))}
        </View>
      </Card>
      <View className="flex-row gap-3">
        <Button variant="outline" className="flex-1" onPress={onBack}>
          {t("Back")}
        </Button>
        <Button
          className="flex-1"
          isLoading={isBusy}
          disabled={!isMappingComplete(mapping)}
          onPress={() => isMappingComplete(mapping) && onContinue(mapping)}
        >
          {t("Continue")}
        </Button>
      </View>
    </Page>
  );
}

interface ReviewProps {
  rows: ReviewRow[];
  selected: Set<string>;
  onSelectedChange: (next: Set<string>) => void;
  isBusy: boolean;
  onBack: () => void;
  onImport: () => void;
}

/** Every row with what importing it does; untick what to leave out. */
function Review({ rows, selected, onSelectedChange, isBusy, onBack, onImport }: ReviewProps) {
  const describe = useDescribeCategory();
  const counts = countByResult(rows);
  const toggle = (key: string) => {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onSelectedChange(next);
  };

  return (
    <Page>
      <Text className="text-sm text-muted-foreground">
        {t(
          "{new} new, {match} matching existing bookings, {duplicate} already imported. Tap a row to leave it out.",
          { new: counts.new, match: counts.match + counts.series, duplicate: counts.duplicate },
        )}
      </Text>
      <Card className="overflow-hidden">
        {rows.map((row, index) => {
          const isOn = selected.has(row.key);
          const category = describe(row.category);
          return (
            <Pressable
              key={row.key}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isOn }}
              onPress={() => toggle(row.key)}
              className={cn(
                "flex-row items-center gap-3 px-4 py-3 active:bg-muted",
                index > 0 && "border-t border-border",
              )}
              style={isOn ? undefined : { opacity: 0.5 }}
            >
              <View
                className={cn(
                  "size-5 items-center justify-center rounded border",
                  isOn ? "border-primary bg-primary" : "border-input",
                )}
              >
                {isOn && <Icon as={Check} color="primary-foreground" size={14} />}
              </View>
              <View className="flex-1">
                <Text className="text-sm font-medium" numberOfLines={1}>
                  {row.description}
                </Text>
                <Text variant="caption" numberOfLines={1}>
                  {row.date} · {t(resultLabels[row.result])} · {category.emoji} {category.label}
                </Text>
              </View>
              <Amount value={row.amount} kind={row.type} />
            </Pressable>
          );
        })}
      </Card>
      <View className="flex-row gap-3">
        <Button variant="outline" className="flex-1" onPress={onBack}>
          {t("Back")}
        </Button>
        <Button
          className="flex-1"
          isLoading={isBusy}
          disabled={selected.size === 0}
          onPress={onImport}
        >
          {t("Import {count}", { count: selected.size })}
        </Button>
      </View>
    </Page>
  );
}
