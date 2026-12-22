import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { Amount } from "@/components/react/shared/Amount";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { formatPattern, parseDateString } from "@/lib/format";
import { t } from "@/lib/i18n";
import { parseRepeatKey, repeatKey, repeatLabel, repeatPresets } from "@/lib/recurring/summary";
import type { Transaction } from "@/shared/types";

import { ConversionCandidates } from "./recurring/ConversionCandidates";

interface RecurringConversionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  sourceTransaction: Transaction | null;
}

/** Turns a booking, and earlier bookings like it, into a recurring series. */
export default function RecurringConversionModal({
  open,
  onOpenChange,
  onSuccess,
  sourceTransaction: source,
}: RecurringConversionModalProps) {
  const [name, setName] = useState("");
  const [repeat, setRepeat] = useState(repeatKey("monthly", 1));
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [candidates, setCandidates] = useState<Transaction[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [isDetecting, setIsDetecting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !source) return;
    setName(source.description);
    setRepeat(repeatKey("monthly", 1));
    setStartDate(source.date);
    setEndDate("");
    setError(null);
    setCandidates([]);
    setSelected(new Set());
    setIsDetecting(true);
    let isCurrent = true;
    api
      .post<{ similar: Transaction[] }>("/api/recurring/detect-similar", {
        transactionId: source.id,
      })
      .then(({ similar }) => {
        if (!isCurrent) return;
        setCandidates(similar);
        setSelected(new Set(similar.map((tx) => tx.id)));
      })
      .catch(
        (err) => isCurrent && setError(errorMessage(err, t("Could not look for similar bookings"))),
      )
      .finally(() => isCurrent && setIsDetecting(false));
    return () => {
      isCurrent = false;
    };
  }, [open, source]);

  if (!source) return null;

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const submit = async () => {
    if (!name.trim()) return setError(t("Give the series a name."));
    if (!startDate) return setError(t("Choose a start date."));
    setIsSaving(true);
    setError(null);
    try {
      await api.post("/api/recurring/convert", {
        transactionId: source.id,
        description: name.trim(),
        amount: Math.abs(source.amount),
        category: source.category,
        ...parseRepeatKey(repeat),
        startDate,
        endDate: endDate || null,
        accountId: source.accountId,
        additionalTransactionIds: [...selected],
      });
      emit("recurring-changed");
      emit("transactions-changed");
      onSuccess();
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, t("Could not create the recurring series")));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("Make recurring")}
      description={t("Create a series from this booking and link the earlier ones.")}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
            {t("Cancel")}
          </Button>
          <Button onClick={submit} disabled={isSaving || isDetecting}>
            {isSaving && <Loader2 className="animate-spin" />}
            {t("Create series")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {error && <ErrorState message={error} />}
        <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/60 px-4 py-3 text-sm">
          <div className="min-w-0">
            <p className="truncate font-medium">{source.description}</p>
            <p className="text-xs text-muted-foreground">
              {formatPattern(parseDateString(source.date), "d MMM yyyy")}
            </p>
          </div>
          <Amount value={source.amount} kind={source.type} />
        </div>
        <Field id="convert-name" label={t("Series name")}>
          <Input id="convert-name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field id="convert-repeats" label={t("Repeats")}>
          <Select value={repeat} onValueChange={setRepeat}>
            <SelectTrigger id="convert-repeats" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {repeatPresets.map((p) => (
                <SelectItem
                  key={repeatKey(p.frequency, p.interval)}
                  value={repeatKey(p.frequency, p.interval)}
                >
                  {repeatLabel(p.frequency, p.interval)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Field id="convert-start" label={t("Starts")}>
            <Input
              id="convert-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </Field>
          <Field id="convert-end" label={t("Ends (optional)")}>
            <Input
              id="convert-end"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </Field>
        </div>
        <ConversionCandidates
          source={source}
          candidates={candidates}
          selected={selected}
          onToggle={toggle}
          onToggleAll={() =>
            setSelected(
              selected.size === candidates.length
                ? new Set()
                : new Set(candidates.map((c) => c.id)),
            )
          }
          onAdd={(tx) => {
            setCandidates((list) => [tx, ...list]);
            setSelected((prev) => new Set(prev).add(tx.id));
          }}
          isDetecting={isDetecting}
        />
      </div>
    </ResponsiveDialog>
  );
}
