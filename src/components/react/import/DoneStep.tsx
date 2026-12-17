import { CheckCircle2 } from "lucide-react";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import type { ImportOutcome } from "@/lib/statementImport";

interface DoneStepProps {
  outcome: ImportOutcome;
  doneHref: string;
  onAnother: () => void;
}

/** After the import: what was written, and where to go next. */
export function DoneStep({ outcome, doneHref, onAnother }: DoneStepProps) {
  const parts = [
    `${outcome.created} added`,
    `${outcome.merged} merged into existing bookings`,
    ...(outcome.skipped ? [`${outcome.skipped} already in the account, skipped`] : []),
  ];
  return (
    <SectionCard>
      <div role="status">
        <EmptyState
          icon={CheckCircle2}
          iconKind="income"
          title="Import finished"
          description={`${parts.join(", ")}.`}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={onAnother}>
                Import another file
              </Button>
              <Button asChild>
                <a href={doneHref}>View transactions</a>
              </Button>
            </div>
          }
        />
      </div>
    </SectionCard>
  );
}
