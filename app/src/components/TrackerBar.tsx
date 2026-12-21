import { tRich } from "@/lib/i18n/rich";
import { t } from "@/lib/i18n";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Mail, Plus } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import type { Invitation, Tracker } from "@/shared/types";

import { api } from "~/lib/api";
import { notify, notifyError } from "~/lib/feedback";
import { resetFilters } from "~/lib/filters";
import { useTrackers } from "~/lib/queries";

import { Sheet, SheetOption } from "./Sheet";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Icon } from "./ui/icon";
import { Input } from "./ui/input";
import { Text } from "./ui/text";

/** The web's TrackerSwitcher and invitation bell: switch, create, join a tracker. */
export function TrackerBar() {
  const { data } = useTrackers();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const trackers = data?.data ?? [];
  const current = trackers.find((tx) => tx.id === data?.currentTrackerId);
  const name = current?.name ?? "Carrot Tracker";

  // Every cached answer belongs to the tracker that was active.
  const afterSwitch = async () => {
    setIsOpen(false);
    await queryClient.resetQueries();
    resetFilters();
  };

  const switchTo = async (id: string) => {
    try {
      await api.post(`/api/trackers/${id}/switch`);
      await afterSwitch();
    } catch (err) {
      notifyError(err);
    }
  };

  const create = async () => {
    setIsCreating(true);
    try {
      const tracker = await api.post<Tracker>("/api/trackers", { name: newName.trim() });
      setNewName("");
      await switchTo(tracker.id);
    } catch (err) {
      notifyError(err);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <View className="gap-2 px-4 pt-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("Tracker {name}. Switch or create a tracker", { name })}
        onPress={() => setIsOpen(true)}
        className="h-11 flex-row items-center gap-2.5 self-start rounded-md pr-2 active:bg-muted"
      >
        <View className="size-8 items-center justify-center rounded-md bg-brand-soft">
          <Text className="text-sm font-semibold text-brand-ink">
            {name.charAt(0).toUpperCase()}
          </Text>
        </View>
        <Text className="text-base font-semibold">{name}</Text>
        <Icon as={ChevronDown} color="muted-foreground" size={16} />
      </Pressable>

      <Invitations onJoined={afterSwitch} />

      <Sheet title={t("Trackers")} isOpen={isOpen} onClose={() => setIsOpen(false)}>
        {trackers.map((tracker) => (
          <SheetOption
            key={tracker.id}
            label={tracker.name}
            detail={
              tracker.id === current?.id
                ? t("Active")
                : tracker.role === "owner"
                  ? t("Owner")
                  : t("Member")
            }
            isSelected={tracker.id === current?.id}
            onPress={() => switchTo(tracker.id)}
          />
        ))}
        <View className="gap-2 px-3 pt-4">
          <Text variant="label">{t("New tracker")}</Text>
          <View className="flex-row items-center gap-2">
            <Input
              className="flex-1"
              value={newName}
              onChangeText={setNewName}
              placeholder={t("e.g. Household")}
              accessibilityLabel={t("New tracker name")}
            />
            <Button
              size="sm"
              icon={Plus}
              isLoading={isCreating}
              disabled={!newName.trim()}
              onPress={create}
            >
              {t("Create")}
            </Button>
          </View>
        </View>
      </Sheet>
    </View>
  );
}

/** Pending invitations to other trackers, to join or decline. */
function Invitations({ onJoined }: { onJoined: () => Promise<void> }) {
  const invitations = useQuery({
    queryKey: ["invitations"],
    queryFn: () => api.get<Invitation[]>("/api/invitations"),
    refetchInterval: 60_000,
  });
  const [busy, setBusy] = useState<string | null>(null);

  const respond = async (invitation: Invitation, action: "accept" | "decline") => {
    setBusy(invitation.id);
    try {
      await api.post(`/api/invitations/${invitation.id}/${action}`);
      await invitations.refetch();
      if (action === "accept") {
        notify(t("You joined {trackerName}", { trackerName: invitation.trackerName }));
        await onJoined();
      } else {
        notify(t("Invitation declined"));
      }
    } catch (err) {
      notifyError(err);
    } finally {
      setBusy(null);
    }
  };

  return (invitations.data ?? []).map((invitation) => (
    <Card key={invitation.id} className="gap-3 p-4">
      <View className="flex-row items-center gap-2">
        <Icon as={Mail} color="muted-foreground" size={16} />
        <Text className="flex-1 text-sm">
          {tRich("You are invited to {tracker}", {
            tracker: <Text className="text-sm font-semibold">{invitation.trackerName}</Text>,
          })}
        </Text>
      </View>
      <View className="flex-row gap-2">
        <Button
          size="sm"
          className="flex-1"
          isLoading={busy === invitation.id}
          onPress={() => respond(invitation, "accept")}
        >
          {t("Join")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="flex-1"
          disabled={busy === invitation.id}
          onPress={() => respond(invitation, "decline")}
        >
          {t("Decline")}
        </Button>
      </View>
    </Card>
  ));
}
