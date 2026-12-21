import { useState } from "react";

import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { t, tn } from "@/lib/i18n";
import type { ColumnMapping, ParseError } from "@/lib/parsers/types";
import {
  type ColumnKey,
  isMappingComplete as isComplete,
  mappingFields as fields,
} from "@/lib/statementImport";

const ignore = "__ignore__";

interface MappingStepProps {
  headers: string[];
  sampleRows: Record<string, string>[];
  initial?: Partial<ColumnMapping>;
  /** Rows the previous attempt rejected, so a wrong mapping is not silent. */
  errors?: ParseError[];
  isBusy: boolean;
  onBack: () => void;
  onContinue: (mapping: ColumnMapping) => void;
}

/** Step 2, only when the columns could not be detected: pick each one by hand. */
export function MappingStep({
  headers,
  sampleRows,
  initial,
  errors = [],
  isBusy,
  onBack,
  onContinue,
}: MappingStepProps) {
  const [mapping, setMapping] = useState<Partial<ColumnMapping>>(initial ?? {});
  const complete = isComplete(mapping) ? mapping : null;

  const set = (key: ColumnKey, value: string) =>
    setMapping((prev) => {
      const next = { ...prev };
      if (value === ignore) delete next[key];
      else next[key] = value;
      return next;
    });

  const preview = (row: Record<string, string>, key: ColumnKey) => {
    const column = mapping[key];
    return (column && row[column]) || "–";
  };

  return (
    <SectionCard
      title={t("Map columns")}
      description={t("The columns of this file could not be detected. Tell us which one is which.")}
    >
      <div className="flex flex-col gap-5">
        {errors.length > 0 && (
          <div role="alert" className="rounded-lg bg-expense-soft px-4 py-3 text-sm">
            <p className="font-semibold text-expense">
              {tn("{count} row was rejected", "{count} rows were rejected", errors.length)}
            </p>
            <ul className="mt-1 list-inside list-disc text-foreground">
              {errors.slice(0, 3).map((e, i) => (
                <li key={i}>
                  {e.row > 0 ? `${t("Row {row}", { row: e.row })}: ` : ""}
                  {e.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((field) => {
            const id = `map-${field.key}`;
            return (
              <Field
                key={field.key}
                id={id}
                label={t(field.label)}
                hint={field.hint && t(field.hint)}
              >
                <Select
                  value={mapping[field.key] ?? ignore}
                  onValueChange={(v) => set(field.key, v)}
                >
                  <SelectTrigger
                    id={id}
                    className="w-full"
                    aria-describedby={field.hint ? `${id}-hint` : undefined}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ignore}>{t("Not in this file")}</SelectItem>
                    {headers.map((h) => (
                      <SelectItem key={h} value={h}>
                        {h}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            );
          })}
        </div>

        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <caption className="sr-only">{t("Preview of the first three rows")}</caption>
            <thead className="bg-muted text-left text-xs font-semibold text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2.5">
                  {t("Date")}
                </th>
                <th scope="col" className="px-3 py-2.5">
                  {t("Description")}
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  {t("Amount")}
                </th>
              </tr>
            </thead>
            <tbody>
              {sampleRows.slice(0, 3).map((row, i) => (
                <tr key={i} className="border-t">
                  <td className="px-3 py-2.5 tabular-nums">{preview(row, "dateColumn")}</td>
                  <td className="max-w-[240px] truncate px-3 py-2.5">
                    {preview(row, "descriptionColumn")}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {mapping.amountColumn
                      ? preview(row, "amountColumn")
                      : `${preview(row, "debitColumn")} / ${preview(row, "creditColumn")}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {!complete && (
            <p className="mr-auto text-sm text-muted-foreground">
              {t("Pick a date, a description and an amount (or debit and credit).")}
            </p>
          )}
          <Button variant="ghost" onClick={onBack}>
            {t("Back")}
          </Button>
          <Button disabled={!complete || isBusy} onClick={() => complete && onContinue(complete)}>
            {isBusy ? t("Reading…") : t("Continue")}
          </Button>
        </div>
      </div>
    </SectionCard>
  );
}
