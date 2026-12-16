import AccuracyTrendChart from "@/components/react/AccuracyTrendChart";

import { AiModelCard } from "./AiModelCard";
import { LearnedRulesCard } from "./LearnedRulesCard";
import { OpenGroupsCard } from "./OpenGroupsCard";

interface AiSettingsProps {
  trackerId: string;
}

/** Settings · AI categorization (owner only). */
export default function AiSettings({ trackerId }: AiSettingsProps) {
  return (
    <>
      <AiModelCard trackerId={trackerId} />
      <OpenGroupsCard />
      <AccuracyTrendChart trackerId={trackerId} />
      <LearnedRulesCard />
    </>
  );
}
