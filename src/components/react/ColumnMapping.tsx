import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ColumnMapping, ParseError } from "@/lib/parsers/types";

interface ColumnMappingProps {
  headers: string[];
  sampleRows: Record<string, string>[];
  detectedMapping?: ColumnMapping;
  /** Rows the previous parse rejected, so a second wrong mapping is not silent. */
  errors?: ParseError[];
  onMappingChange?: (mapping: ColumnMapping) => void;
  /** Receives the mapping this component validated -- the caller holds none of its own. */
  onContinue: (mapping: ColumnMapping) => void;
}

const REQUIRED_COLUMNS = [
  { key: "dateColumn", label: "Date", required: true },
  { key: "descriptionColumn", label: "Description", required: true },
  { key: "amountColumn", label: "Amount (single column)", required: false },
  { key: "debitColumn", label: "Debit/Withdrawal", required: false },
  { key: "creditColumn", label: "Credit/Deposit", required: false },
];

export default function ColumnMapping({
  headers,
  sampleRows,
  detectedMapping,
  errors = [],
  onMappingChange,
  onContinue,
}: ColumnMappingProps) {
  const [mapping, setMapping] = useState<Partial<ColumnMapping>>(detectedMapping || {});

  const handleColumnChange = (columnKey: string, value: string) => {
    const newMapping = { ...mapping };

    if (value === "__ignore__") {
      delete (newMapping as Record<string, string | undefined>)[columnKey];
    } else {
      (newMapping as Record<string, string>)[columnKey] = value;
    }

    setMapping(newMapping);

    // Validate and notify parent
    if (isValidMapping(newMapping)) {
      onMappingChange?.(newMapping);
    }
  };

  // A type predicate rather than a boolean, so a validated mapping can be handed
  // to the caller without an assertion.
  const isValidMapping = (m: Partial<ColumnMapping>): m is ColumnMapping => {
    // Must have date and description
    if (!m.dateColumn || !m.descriptionColumn) return false;

    // Must have either amount column OR debit/credit columns
    const hasAmount = !!m.amountColumn;
    const hasDebitCredit = !!m.debitColumn || !!m.creditColumn;

    return hasAmount || hasDebitCredit;
  };

  const validMapping = isValidMapping(mapping) ? mapping : null;

  const getPreviewValue = (row: Record<string, string>, columnKey: string): string => {
    const columnName = (mapping as Record<string, string | undefined>)[columnKey];
    if (!columnName) return "-";
    return row[columnName] || "-";
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Map CSV Columns</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <p className="text-muted-foreground text-sm">
          {detectedMapping
            ? "We detected the columns in your CSV file. Please verify the mapping is correct, or adjust if needed."
            : "We could not work out which column is which. Please pick them below."}
        </p>

        {errors.length > 0 && (
          <div
            className="bg-destructive/10 border-destructive/20 text-destructive space-y-1 rounded-md border px-4 py-3 text-sm"
            aria-label="Parse errors"
          >
            <p className="font-medium">
              {errors.length} {errors.length === 1 ? "row was" : "rows were"} rejected with the
              current mapping:
            </p>
            <ul className="list-inside list-disc text-xs">
              {errors.slice(0, 3).map((error, idx) => (
                <li key={idx}>
                  {error.row > 0 ? `Row ${error.row}: ` : ""}
                  {error.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Column mapping dropdowns */}
        <div className="grid gap-4 md:grid-cols-2">
          {REQUIRED_COLUMNS.map((col) => (
            <div key={col.key} className="space-y-2">
              <Label htmlFor={col.key}>
                {col.label}
                {col.required && <span className="text-destructive">*</span>}
              </Label>
              <Select
                value={(mapping as Record<string, string | undefined>)[col.key] || "__ignore__"}
                onValueChange={(value) => handleColumnChange(col.key, value)}
              >
                <SelectTrigger id={col.key}>
                  <SelectValue placeholder="Select column" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__ignore__">-- Ignore --</SelectItem>
                  {headers.map((header) => (
                    <SelectItem key={header} value={header}>
                      {header}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>

        {/* Preview table */}
        <div className="space-y-2">
          <Label>Preview (first 3 rows)</Label>
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">Date</TableHead>
                  <TableHead className="text-xs">Description</TableHead>
                  <TableHead className="text-xs">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sampleRows.slice(0, 3).map((row, idx) => (
                  <TableRow key={idx}>
                    <TableCell className="text-xs">{getPreviewValue(row, "dateColumn")}</TableCell>
                    <TableCell className="max-w-[200px] truncate text-xs">
                      {getPreviewValue(row, "descriptionColumn")}
                    </TableCell>
                    <TableCell className="text-xs">
                      {mapping.amountColumn
                        ? getPreviewValue(row, "amountColumn")
                        : `${getPreviewValue(row, "debitColumn")} / ${getPreviewValue(row, "creditColumn")}`}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        {/* Validation message */}
        {!validMapping && (
          <p className="text-destructive text-sm">
            Please select Date and Description columns, plus either an Amount column OR Debit/Credit
            columns.
          </p>
        )}

        {/* Continue button */}
        <Button
          onClick={() => validMapping && onContinue(validMapping)}
          disabled={!validMapping}
          className="w-full"
        >
          Looks Good, Continue
        </Button>
      </CardContent>
    </Card>
  );
}
