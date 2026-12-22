import { t } from "@/lib/i18n";
import { View } from "react-native";

import { nextChristmas } from "@/lib/surprise";

import { DateField } from "./DateField";
import { SwitchRow } from "./SwitchRow";
import { Field } from "./ui/input";

interface SurpriseFieldProps {
  /** The reveal day, or empty when it is no surprise. */
  value: string;
  onChange: (value: string) => void;
}

/** The web's SurpriseField: hides what was bought from the other members until a day. */
export function SurpriseField({ value, onChange }: SurpriseFieldProps) {
  const isOn = value !== "";
  return (
    <View className="gap-3">
      <SwitchRow
        label={t("Keep it a surprise")}
        hint={t(
          "Others in this tracker see the amount, but not what it was, until the reveal day.",
        )}
        value={isOn}
        onChange={(checked) => onChange(checked ? nextChristmas() : "")}
      />
      {isOn && (
        <Field label={t("Reveal on")}>
          <DateField label={t("Reveal on")} value={value} onChange={onChange} />
        </Field>
      )}
    </View>
  );
}
