import AccuracyTrendChart from "@/components/react/AccuracyTrendChart";

import { AiModelCard } from "./AiModelCard";
import { LearnedRulesCard } from "./LearnedRulesCard";

interface AiSettingsProps {
  trackerId: string;
}

/** Settings · AI categorization (owner only). */
export default function AiSettings({ trackerId }: AiSettingsProps) {
  return (
    <>
      <AiModelCard trackerId={trackerId} />
      <AccuracyTrendChart trackerId={trackerId} />
      <LearnedRulesCard />
    </>
  );
}
