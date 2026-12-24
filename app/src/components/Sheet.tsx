import { t } from "@/lib/i18n";
import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";

import { useCountSheet } from "~/lib/openSheets";

import { Text } from "./ui/text";

interface SheetProps {
  title: string;
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** A panel from the bottom edge, the phone's version of the web's popovers and dialogs. */
export function Sheet({ title, isOpen, onClose, children }: SheetProps) {
  useCountSheet(isOpen);
  return (
    <Modal visible={isOpen} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end bg-black/40" onPress={onClose}>
        {/* Taps inside the panel must not close it. */}
        <Pressable className="max-h-[85%] rounded-t-2xl bg-popover pt-4" onPress={() => {}}>
          <Text variant="overline" className="px-5 pb-2" accessibilityRole="header">
            {title}
          </Text>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="px-2 pb-10">
            <View className="gap-1">{children}</View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

interface SheetOptionProps {
  label: string;
  detail?: string;
  isSelected?: boolean;
  onPress: () => void;
}

/** One choice in a Sheet. */
export function SheetOption({ label, detail, isSelected = false, onPress }: SheetOptionProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      onPress={onPress}
      className="min-h-12 flex-row items-center justify-between gap-3 rounded-md px-3 active:bg-muted"
    >
      <Text className={isSelected ? "text-base font-semibold" : "text-base"}>{label}</Text>
      {(detail || isSelected) && <Text variant="caption">{detail ?? t("Selected")}</Text>}
    </Pressable>
  );
}
