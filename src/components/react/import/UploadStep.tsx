import { FileUp, Loader2 } from "lucide-react";
import { useId, useRef, useState } from "react";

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
import { useIsDemo } from "@/hooks/useIsDemo";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Account } from "@/shared/types";

const maxBytes = 5 * 1024 * 1024;

interface UploadStepProps {
  accounts: Account[];
  isLoadingAccounts: boolean;
  accountId: string;
  onAccountChange: (id: string) => void;
  onFile: (file: File) => void;
  isUploading: boolean;
  /** Shown under the drop zone, e.g. a rejected file. */
  error?: string | null;
}

function isCsv(file: File): boolean {
  return (
    file.name.toLowerCase().endsWith(".csv") ||
    file.type === "text/csv" ||
    file.type === "application/vnd.ms-excel"
  );
}

/** Step 1: the target account and the file, by drop or by the file picker. */
export function UploadStep({
  accounts,
  isLoadingAccounts,
  accountId,
  onAccountChange,
  onFile,
  isUploading,
  error,
}: UploadStepProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const hintId = useId();
  const isDemo = useIsDemo();

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!isCsv(file))
      return setFileError(t("That is not a CSV file. Export the statement as CSV."));
    if (file.size > maxBytes) return setFileError(t("The file is larger than 5 MB."));
    setFileError(null);
    onFile(file);
  };

  const message = fileError ?? error;

  return (
    <SectionCard
      title={t("Upload file")}
      description={t("Choose the account the bookings belong to, then add the CSV export.")}
    >
      <div className="flex flex-col gap-4">
        <Field id="statement-account" label={t("Import into account")}>
          <Select value={accountId} onValueChange={onAccountChange} disabled={isLoadingAccounts}>
            <SelectTrigger id="statement-account" className="w-full sm:max-w-xs">
              <SelectValue
                placeholder={isLoadingAccounts ? t("Loading accounts…") : t("No account")}
              />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (isDemo) return;
            pick(e.dataTransfer.files[0]);
          }}
          className={cn(
            "flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-input px-6 py-10 text-center transition-colors",
            isDragging && "border-primary bg-muted",
          )}
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
            {isUploading ? (
              <Loader2 aria-hidden="true" className="size-[22px] animate-spin" />
            ) : (
              <FileUp aria-hidden="true" className="size-[22px]" />
            )}
          </span>
          <div className="flex flex-col gap-1">
            <p className="font-semibold">
              {isUploading
                ? t("Reading your statement…")
                : isDemo
                  ? t("The demo brings its own statement")
                  : t("Drop a CSV file here")}
            </p>
            <p id={hintId} className="text-sm text-muted-foreground">
              {t("N26, Erste, George, Sparkasse and most other banks. Up to 5 MB.")}
            </p>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button
            variant="outline"
            aria-describedby={hintId}
            disabled={isUploading}
            onClick={() =>
              isDemo
                ? onFile(new File([], `${t("Sample statement")}.csv`))
                : inputRef.current?.click()
            }
          >
            {isDemo ? t("Use the sample statement") : t("Choose file")}
          </Button>
        </div>
        {message && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {message}
          </p>
        )}
      </div>
    </SectionCard>
  );
}
