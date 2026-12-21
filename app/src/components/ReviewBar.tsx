import { t } from "@/lib/i18n";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import type { TransactionPage } from "@/lib/transactionQuery";
import type { CategorizeResponse } from "@/shared/types";

import { api } from "~/lib/api";
import { notify, notifyError } from "~/lib/feedback";

import { Button } from "./ui/button";
import { Chip } from "./ui/chip";

interface ReviewBarProps {
  isActive: boolean;
  onToggle: () => void;
}

/** The web's ReviewBanner: bookings the AI was unsure about, and a second try. */
export function ReviewBar({ isActive, onToggle }: ReviewBarProps) {
  const queryClient = useQueryClient();
  const [isRunning, setIsRunning] = useState(false);
  const review = useQuery({
    queryKey: ["transactions", "review"],
    queryFn: () =>
      api.get<TransactionPage>("/api/transactions", { categoryStatus: "review", perPage: 100 }),
  });
  const count = review.data?.total ?? 0;
  if (count === 0 && !isActive) return null;

  const categorize = async () => {
    setIsRunning(true);
    try {
      const { results, aiStatus } = await api.post<CategorizeResponse>("/api/ai/categorize", {
        transactionIds: review.data?.data.map((tx) => tx.id) ?? [],
      });
      const unsure = results.filter((r) => r.categoryStatus === "review").length;
      notify(
        aiStatus === "failed"
          ? t("AI unavailable. Sorted by rules instead; they stay marked for review.")
          : unsure
            ? t("Categorized {count}, {unsure} still need a check.", {
                count: results.length,
                unsure,
              })
            : t("Categorized {count}.", { count: results.length }),
      );
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
    } catch (err) {
      notifyError(err);
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <View className="flex-row items-center gap-2">
      <Chip
        label={t("Needs review · {count}", { count })}
        isSelected={isActive}
        onPress={onToggle}
      />
      {count > 0 && review.data?.aiEnabled && (
        <Button
          variant="ghost"
          size="sm"
          icon={Sparkles}
          isLoading={isRunning}
          onPress={categorize}
        >
          {t("Let the AI try again")}
        </Button>
      )}
    </View>
  );
}
