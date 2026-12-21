import { Sparkles } from "lucide-react";

import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** At or above this the AI's category is trusted; below it asks for a check. */
export const confidentThreshold = 0.8;

interface ConfidenceChipProps {
  /** 0 to 1. */
  confidence: number;
  className?: string;
}

/** "AI 94%" in purple, or "AI 61%, check" in amber below 80%. */
export function ConfidenceChip({ confidence, className }: ConfidenceChipProps) {
  const isConfident = confidence >= confidentThreshold;
  const percent = Math.round(confidence * 100);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap",
        isConfident ? "text-ai" : "text-warning",
        className,
      )}
    >
      <Sparkles aria-hidden="true" className="size-3" strokeWidth={2.25} />
      {isConfident ? t("AI {percent}%", { percent }) : t("AI {percent}%, check", { percent })}
    </span>
  );
}
