import { useEffect, useState } from "react";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { useAccounts } from "@/hooks/useAccounts";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { t } from "@/lib/i18n";
import type { ColumnMapping, ParseError } from "@/lib/parsers/types";
import {
  defaultSelection,
  type ImportOutcome,
  type ReviewRow,
  saveImport,
  toReviewRows,
  type UploadResponse,
} from "@/lib/statementImport";
import type { AiStatus } from "@/shared/types";

import { DoneStep } from "./import/DoneStep";
import { uploadStatement } from "./import/importApi";
import { ImportStepper, type StepInfo } from "./import/ImportStepper";
import { MappingStep } from "./import/MappingStep";
import { ReviewStep } from "./import/ReviewStep";
import { UploadStep } from "./import/UploadStep";

interface BankStatementUploadProps {
  /** Where "View transactions" goes once the import is done. */
  redirectOnSuccess?: string;
}

type Phase =
  | { step: "upload" }
  | {
      step: "mapping";
      headers: string[];
      sampleRows: Record<string, string>[];
      errors: ParseError[];
    }
  | { step: "review"; rows: ReviewRow[]; errors: ParseError[]; aiStatus?: AiStatus }
  | { step: "done"; outcome: ImportOutcome };

const stepIndex: Record<Phase["step"], number> = { upload: 0, mapping: 1, review: 2, done: 3 };

/** Import a bank statement CSV: upload, map columns if needed, review, import. */
export default function BankStatementUpload({
  redirectOnSuccess = "/dashboard/transactions",
}: BankStatementUploadProps) {
  const { accounts, isLoading: isLoadingAccounts } = useAccounts();
  const [accountId, setAccountId] = useState("");
  const [phase, setPhase] = useState<Phase>({ step: "upload" });
  const [file, setFile] = useState<File | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | undefined>(undefined);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accountId && accounts[0]) setAccountId(accounts[0].id);
  }, [accounts, accountId]);

  const show = (data: UploadResponse) => {
    if (data.requiresMapping) {
      setPhase({
        step: "mapping",
        headers: data.headers ?? [],
        sampleRows: data.sampleRows ?? [],
        // Row 0 is the parser's "could not detect" notice, which this step already says.
        errors: (data.errors ?? []).filter((e) => e.row > 0),
      });
      return;
    }
    const rows = toReviewRows(data);
    setSelected(defaultSelection(rows));
    setPhase({ step: "review", rows, errors: data.errors ?? [], aiStatus: data.aiStatus });
  };

  const read = async (target: File, columns?: ColumnMapping) => {
    setIsBusy(true);
    setError(null);
    try {
      show(await uploadStatement(target, accountId, columns));
    } catch (err) {
      setError(errorMessage(err, t("The file could not be read.")));
    } finally {
      setIsBusy(false);
    }
  };

  const restart = () => {
    setPhase({ step: "upload" });
    setFile(null);
    setMapping(undefined);
    setError(null);
  };

  const runImport = async () => {
    if (phase.step !== "review") return;
    setIsBusy(true);
    setError(null);
    try {
      const outcome = await saveImport(
        api,
        phase.rows.filter((r) => selected.has(r.key)),
        accountId,
      );
      emit("transactions-changed");
      setPhase({ step: "done", outcome });
    } catch (err) {
      setError(errorMessage(err, t("The import failed. Nothing was lost; try again.")));
    } finally {
      setIsBusy(false);
    }
  };

  const accountName = accounts.find((a) => a.id === accountId)?.name;
  const rowCount = phase.step === "review" ? phase.rows.length : null;
  const steps: StepInfo[] = [
    {
      title: t("Upload file"),
      detail: file
        ? `${file.name}${rowCount !== null ? ` · ${t("{rowCount} rows", { rowCount })}` : ""}`
        : t("CSV, up to 5 MB"),
    },
    {
      title: t("Map columns"),
      detail:
        phase.step === "mapping"
          ? t("Pick date, description and amount")
          : mapping
            ? t("Mapped by hand")
            : t("Detected automatically"),
    },
    {
      title: t("Review and import"),
      detail: accountName ? t("Into account {accountName}", { accountName }) : t("Into no account"),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <ImportStepper steps={steps} current={stepIndex[phase.step]} />

      {phase.step === "upload" && (
        <UploadStep
          accounts={accounts}
          isLoadingAccounts={isLoadingAccounts}
          accountId={accountId}
          onAccountChange={setAccountId}
          isUploading={isBusy}
          error={error}
          onFile={(next) => {
            setFile(next);
            setMapping(undefined);
            void read(next);
          }}
        />
      )}

      {phase.step === "mapping" && error && <ErrorState title={t("Not read")} message={error} />}

      {phase.step === "mapping" && file && (
        <MappingStep
          headers={phase.headers}
          sampleRows={phase.sampleRows}
          initial={mapping}
          errors={phase.errors}
          isBusy={isBusy}
          onBack={restart}
          onContinue={(columns) => {
            setMapping(columns);
            void read(file, columns);
          }}
        />
      )}

      {phase.step === "review" && (
        <ReviewStep
          rows={phase.rows}
          selected={selected}
          onSelectedChange={setSelected}
          onCategoryChange={(key, category) =>
            setPhase({
              ...phase,
              rows: phase.rows.map((r) =>
                r.key === key
                  ? { ...r, category, categorySource: "manual", categoryStatus: "confirmed" }
                  : r,
              ),
            })
          }
          errors={phase.errors}
          aiStatus={phase.aiStatus}
          isSaving={isBusy}
          saveError={error}
          onBack={restart}
          onImport={runImport}
        />
      )}

      {phase.step === "done" && (
        <DoneStep outcome={phase.outcome} doneHref={redirectOnSuccess} onAnother={restart} />
      )}
    </div>
  );
}
