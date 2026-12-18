import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react-native";
import { useState } from "react";
import { Modal, Pressable, View } from "react-native";

import { errorMessage } from "@/lib/api-client";

import { api } from "~/lib/api";
import { resetFilters } from "~/lib/filters";
import { useTrackers } from "~/lib/queries";

import { Icon } from "./ui/icon";
import { Text } from "./ui/text";

/** The web's TrackerSwitcher: the active tracker's initial and name, tap to switch. */
export function TrackerBar() {
  const { data } = useTrackers();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trackers = data?.data ?? [];
  const current = trackers.find((t) => t.id === data?.currentTrackerId);
  const name = current?.name ?? "Carrot Tracker";

  const switchTo = async (id: string) => {
    try {
      await api.post(`/api/trackers/${id}/switch`);
      setIsOpen(false);
      // Every cached answer belongs to the tracker that was active.
      await queryClient.resetQueries();
      resetFilters();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <View className="flex-row items-center px-4 pt-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Tracker ${name}. Switch tracker`}
        disabled={trackers.length < 2}
        onPress={() => setIsOpen(true)}
        className="h-11 flex-row items-center gap-2.5 rounded-md pr-2 active:bg-muted"
      >
        <View className="size-8 items-center justify-center rounded-md bg-brand-soft">
          <Text className="text-sm font-semibold text-brand-ink">
            {name.charAt(0).toUpperCase()}
          </Text>
        </View>
        <Text className="text-base font-semibold">{name}</Text>
        {trackers.length > 1 && <Icon as={ChevronDown} color="muted-foreground" size={16} />}
      </Pressable>

      <Modal
        visible={isOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsOpen(false)}
      >
        <Pressable className="flex-1 justify-end bg-black/40" onPress={() => setIsOpen(false)}>
          <View className="gap-1 rounded-t-2xl bg-popover px-2 pt-4 pb-10">
            <Text variant="overline" className="px-3 pb-2">
              Switch tracker
            </Text>
            {trackers.map((tracker) => (
              <Pressable
                key={tracker.id}
                accessibilityRole="button"
                accessibilityState={{ selected: tracker.id === current?.id }}
                onPress={() => switchTo(tracker.id)}
                className="h-12 flex-row items-center justify-between rounded-md px-3 active:bg-muted"
              >
                <Text className="text-base">{tracker.name}</Text>
                <Text variant="caption">
                  {tracker.id === current?.id ? "Active" : tracker.role}
                </Text>
              </Pressable>
            ))}
            {error && <Text className="px-3 text-sm text-expense">{error}</Text>}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}
