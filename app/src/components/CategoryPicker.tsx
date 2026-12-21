import { t } from "@/lib/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";

import { getCategoryLabel } from "@/lib/categories";
import type { Category, TransactionType } from "@/shared/types";

import { api } from "~/lib/api";
import { notifyError } from "~/lib/feedback";
import { useCategories } from "~/lib/queries";

import { ChipPicker } from "./ChipPicker";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

const NEW = "__new";

interface CategoryPickerProps {
  type: TransactionType;
  value: string;
  onChange: (name: string) => void;
  /** Options before the categories, e.g. "Automatic". */
  leading?: { value: string; label: string; emoji?: string }[];
}

/** The categories of one direction as chips, and a new one made on the spot. */
export function CategoryPicker({ type, value, onChange, leading = [] }: CategoryPickerProps) {
  const queryClient = useQueryClient();
  const { data: categories = [] } = useCategories(type);
  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const create = async () => {
    setIsSaving(true);
    try {
      const created = await api.post<Category>("/api/categories", { name: name.trim(), type });
      await queryClient.invalidateQueries({ queryKey: ["categories"] });
      onChange(created.name);
      setIsCreating(false);
      setName("");
    } catch (err) {
      notifyError(err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View className="gap-2">
      <ChipPicker
        label={t("Category")}
        value={isCreating ? NEW : value}
        options={[
          ...leading,
          ...categories.map((c) => ({
            value: c.name,
            label: getCategoryLabel(c.name),
            emoji: c.emoji,
          })),
          { value: NEW, label: t("+ New category") },
        ]}
        onChange={(next) => {
          setIsCreating(next === NEW);
          if (next !== NEW) onChange(next);
        }}
      />
      {isCreating && (
        <View className="flex-row items-center gap-2">
          <Input
            className="flex-1"
            value={name}
            onChangeText={setName}
            placeholder={t("Category name")}
            accessibilityLabel={t("New category name")}
            autoFocus
          />
          <Button size="sm" isLoading={isSaving} disabled={!name.trim()} onPress={create}>
            {t("Add")}
          </Button>
        </View>
      )}
    </View>
  );
}
