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
import type { ColumnMapping, ParseError } from "@/lib/parsers/types";

type ColumnKey = keyof ColumnMapping;

const fields: { key: ColumnKey; label: string; hint?: string }[] = [
  { key: "dateColumn", label: "Date (required)" },
  { key: "descriptionColumn", label: "Description (required)" },
  { key: "amountColumn", label: "Amount", hint: "One signed column. Or use debit and credit." },
  { key: "debitColumn", label: "Debit (money out)" },
  { key: "creditColumn", label: "Credit (money in)" },
  { key: "counterpartyColumn", label: "Payee or payer", hint: "Preferred over the description." },
  {
    key: "indicatorColumn",
    label: "Debit/credit marker",
    hint: "S/H column for unsigned amounts.",
  },
];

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

function isComplete(m: Partial<ColumnMapping>): m is ColumnMapping {
  return Boolean(
    m.dateColumn && m.descriptionColumn && (m.amountColumn || m.debitColumn || m.creditColumn),
  );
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
      title="Map columns"
      description="The columns of this file could not be detected. Tell us which one is which."
    >
      <div className="flex flex-col gap-5">
        {errors.length > 0 && (
          <div role="alert" className="rounded-lg bg-expense-soft px-4 py-3 text-sm">
            <p className="font-semibold text-expense">
              {errors.length} {errors.length === 1 ? "row was" : "rows were"} rejected
            </p>
            <ul className="mt-1 list-inside list-disc text-foreground">
              {errors.slice(0, 3).map((e, i) => (
                <li key={i}>
                  {e.row > 0 ? `Row ${e.row}: ` : ""}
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
              <Field key={field.key} id={id} label={field.label} hint={field.hint}>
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
                    <SelectItem value={ignore}>Not in this file</SelectItem>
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
            <caption className="sr-only">Preview of the first three rows</caption>
            <thead className="bg-muted text-left text-xs font-semibold text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2.5">
                  Date
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Description
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  Amount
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
              Pick a date, a description and an amount (or debit and credit).
            </p>
          )}
          <Button variant="ghost" onClick={onBack}>
            Back
          </Button>
          <Button disabled={!complete || isBusy} onClick={() => complete && onContinue(complete)}>
            {isBusy ? "Reading…" : "Continue"}
          </Button>
        </div>
      </div>
    </SectionCard>
  );
}
