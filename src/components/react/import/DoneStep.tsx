import { CheckCircle2 } from "lucide-react";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import type { ImportOutcome } from "@/lib/statementImport";

interface DoneStepProps {
  outcome: ImportOutcome;
  doneHref: string;
  onAnother: () => void;
}

/** After the import: what was written, and where to go next. */
export function DoneStep({ outcome, doneHref, onAnother }: DoneStepProps) {
  const parts = [
    t("{created} added", { created: outcome.created }),
    t("{merged} merged into existing bookings", { merged: outcome.merged }),
    ...(outcome.skipped
      ? [t("{skipped} already in the account, skipped", { skipped: outcome.skipped })]
      : []),
  ];
  return (
    <SectionCard>
      <div role="status">
        <EmptyState
          icon={CheckCircle2}
          iconKind="income"
          title={t("Import finished")}
          description={`${parts.join(", ")}.`}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={onAnother}>
                {t("Import another file")}
              </Button>
              <Button asChild>
                <a href={doneHref}>{t("View transactions")}</a>
              </Button>
            </div>
          }
        />
      </div>
    </SectionCard>
  );
}
