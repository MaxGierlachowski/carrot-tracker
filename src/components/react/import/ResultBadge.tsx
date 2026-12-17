import { Check, Plus, Repeat } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { formatDateLabel } from "@/lib/format";
import type { ReviewRow } from "@/lib/statementImport";

/** What importing the row will do, in words. */
export function ResultBadge({ row }: { row: ReviewRow }) {
  switch (row.result) {
    case "new":
      return (
        <Badge variant="income">
          <Plus aria-hidden="true" strokeWidth={2.25} />
          New
        </Badge>
      );
    case "series":
      return (
        <Badge variant="ai" className="max-w-full">
          <Repeat aria-hidden="true" strokeWidth={2.25} />
          <span className="truncate">
            Series {row.matched?.description}, {Math.round(row.confidence)}%
          </span>
        </Badge>
      );
    case "match":
      return (
        <Badge variant="neutral" className="max-w-full">
          <Check aria-hidden="true" strokeWidth={2.25} />
          <span className="truncate">
            Updates booking of {formatDateLabel(row.matched?.date ?? row.date, "days")}
          </span>
        </Badge>
      );
    case "duplicate":
      return <Badge variant="outline">Duplicate, skipped</Badge>;
  }
}
