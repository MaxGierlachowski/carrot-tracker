import { t } from "@/lib/i18n";
import { useState } from "react";
import { View } from "react-native";

import { toDateString } from "@/lib/format";
import type { Trip } from "@/shared/types";

import { DateField } from "./DateField";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/input";
import { Switch } from "./ui/switch";
import { Text } from "./ui/text";

export interface TripValues {
  title: string;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
}

interface TripFormProps {
  trip?: Trip;
  submitLabel: string;
  isSaving: boolean;
  onSubmit: (values: TripValues) => void;
  onCancel: () => void;
}

/** Title, optional dates and a note: the web's TripFormDialog. */
export function TripForm({ trip, submitLabel, isSaving, onSubmit, onCancel }: TripFormProps) {
  const today = toDateString(new Date());
  const [title, setTitle] = useState(trip?.title ?? "");
  const [description, setDescription] = useState(trip?.description ?? "");
  const [hasDates, setHasDates] = useState(Boolean(trip?.startDate));
  const [startDate, setStartDate] = useState(trip?.startDate ?? today);
  const [endDate, setEndDate] = useState(trip?.endDate ?? trip?.startDate ?? today);

  const submit = () =>
    onSubmit({
      title: title.trim(),
      description: description.trim() || null,
      startDate: hasDates ? startDate : null,
      endDate: hasDates ? (endDate < startDate ? startDate : endDate) : null,
    });

  return (
    <View className="gap-4">
      <Field label={t("Title")}>
        <Input value={title} onChangeText={setTitle} placeholder={t("Lisbon weekend")} />
      </Field>
      <Field label={t("Note")}>
        <Input value={description} onChangeText={setDescription} placeholder={t("Optional")} />
      </Field>
      <View className="flex-row items-center justify-between">
        <Text variant="label">{t("Dates")}</Text>
        <Switch value={hasDates} onValueChange={setHasDates} accessibilityLabel={t("Dates")} />
      </View>
      {hasDates && (
        <View className="flex-row gap-3">
          <Field label={t("From")} className="flex-1">
            <DateField label={t("From")} value={startDate} onChange={setStartDate} />
          </Field>
          <Field label={t("To")} className="flex-1">
            <DateField label={t("To")} value={endDate} onChange={setEndDate} />
          </Field>
        </View>
      )}
      <View className="flex-row gap-3">
        <Button variant="outline" className="flex-1" onPress={onCancel}>
          {t("Cancel")}
        </Button>
        <Button className="flex-1" isLoading={isSaving} disabled={!title.trim()} onPress={submit}>
          {submitLabel}
        </Button>
      </View>
    </View>
  );
}
