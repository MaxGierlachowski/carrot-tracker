import { t } from "@/lib/i18n";
import { useQuery } from "@tanstack/react-query";

import { accuracyLine, aiStats } from "@/lib/categoryActions";

import { api } from "~/lib/api";
import { useCurrentTracker } from "~/lib/queries";

import { Card, CardHeader } from "./ui/card";
import { Text } from "./ui/text";

/** The web's AiAccuracyCard in short: how often the AI's category was kept. Hidden before any. */
export function AiAccuracy() {
  const { tracker } = useCurrentTracker();
  const stats = useQuery({
    queryKey: ["ai-stats", tracker?.id],
    queryFn: () => aiStats(api, tracker!.id),
    enabled: Boolean(tracker),
  });
  const line = accuracyLine(stats.data);
  if (!line || !stats.data) return null;
  return (
    <Card>
      <CardHeader
        title={t("AI accuracy")}
        description={t("How often you kept the AI's category")}
      />
      <Text className="px-5 text-3xl font-semibold">
        {Math.round(stats.data.summary.accuracy)}%
      </Text>
      <Text variant="caption" className="px-5 pb-5">
        {line}
      </Text>
    </Card>
  );
}
