import { t } from "@/lib/i18n";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Layers } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { fileGroup, groupLine, openGroups } from "@/lib/categoryActions";
import { formatCurrency } from "@/lib/format";
import type { OpenGroup } from "@/shared/types";

import { api } from "~/lib/api";
import { notify, notifyError } from "~/lib/feedback";
import { invalidateMoney } from "~/lib/queryClient";

import { CategoryPicker } from "./CategoryPicker";
import { EmptyState, ErrorState, LoadingRows } from "./States";
import { Button } from "./ui/button";
import { Card, CardHeader } from "./ui/card";
import { Text } from "./ui/text";

/**
 * The web's OpenGroupsCard: bookings in Other or marked for review, grouped by
 * similar merchant. Filing a group confirms it and teaches a rule.
 */
export function OpenGroups() {
  const groups = useQuery({
    queryKey: ["transactions", "open-groups"],
    queryFn: () => openGroups(api),
  });
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title={t("Sort out open bookings")}
        description={t(
          "Bookings in Other or marked for review, grouped by similar merchant. Pick a category once per group.",
        )}
      />
      {groups.isLoading ? (
        <LoadingRows count={3} />
      ) : groups.error ? (
        <ErrorState error={groups.error} onRetry={() => groups.refetch()} />
      ) : (groups.data ?? []).length === 0 ? (
        <EmptyState
          icon={Layers}
          title={t("Nothing left to sort out")}
          description={t("Every booking has a category you or the AI are sure about.")}
        />
      ) : (
        (groups.data ?? []).map((group) => (
          <GroupRow key={`${group.type}:${group.key}`} group={group} />
        ))
      )}
    </Card>
  );
}

function GroupRow({ group }: { group: OpenGroup }) {
  const [category, setCategory] = useState(group.category === "other" ? "" : group.category);
  const file = useMutation({
    mutationFn: () => fileGroup(api, group, category),
    onSuccess: (message) => {
      notify(message);
      invalidateMoney();
    },
    onError: (err) => notifyError(err, t("The group could not be filed.")),
  });
  return (
    <View className="gap-2 border-t border-border px-4 py-3">
      <Text className="text-sm font-medium" numberOfLines={1}>
        {group.name}
        <Text className="text-sm text-muted-foreground">
          {` · ${groupLine(group)} · ${formatCurrency(group.total)}`}
        </Text>
      </Text>
      <Text variant="caption" numberOfLines={1}>
        {group.samples.join(" · ")}
      </Text>
      <CategoryPicker type={group.type} value={category} onChange={setCategory} />
      <Button
        size="sm"
        className="self-start"
        disabled={!category}
        isLoading={file.isPending}
        onPress={() => file.mutate()}
      >
        {t("Apply")}
      </Button>
    </View>
  );
}
