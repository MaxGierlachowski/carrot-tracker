import { t } from "@/lib/i18n";
import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { Pressable } from "react-native";

import { Icon } from "./ui/icon";

/** The round Add button of the web's mobile bar, floating above the list. */
export function AddButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("Add transaction")}
      onPress={() => router.push("/add")}
      className="absolute right-5 bottom-5 size-14 items-center justify-center rounded-full bg-primary shadow-lg active:opacity-90"
    >
      <Icon as={Plus} color="primary-foreground" size={26} />
    </Pressable>
  );
}
