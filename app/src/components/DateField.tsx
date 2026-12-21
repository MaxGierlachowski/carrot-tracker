import { getLanguage, t } from "@/lib/i18n";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Calendar } from "lucide-react-native";
import { Platform, Pressable } from "react-native";

import { formatDate, parseDateString, toDateString } from "@/lib/format";

import { Icon } from "./ui/icon";
import { Text } from "./ui/text";

interface DateFieldProps {
  /** `YYYY-MM-DD`, as the API takes it. */
  value: string;
  onChange: (value: string) => void;
  label: string;
}

/** A date as the system picker shows it; the value stays a date-only string. */
export function DateField({ value, onChange, label }: DateFieldProps) {
  // An empty value opens on today and reads "Pick a date" until one is chosen.
  const date = value ? parseDateString(value) : new Date();
  if (Platform.OS === "ios") {
    return (
      <DateTimePicker
        value={date}
        mode="date"
        display="compact"
        locale={getLanguage()}
        accessibilityLabel={label}
        onValueChange={(_, picked) => onChange(toDateString(picked))}
      />
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        value
          ? t("{label}: {date}. Change", { label, date: formatDate(value, "long") })
          : t("{label}: pick a date", { label })
      }
      onPress={() =>
        DateTimePickerAndroid.open({
          value: date,
          mode: "date",
          onValueChange: (_, picked) => onChange(toDateString(picked)),
        })
      }
      className="h-11 flex-row items-center justify-between rounded-md border border-input bg-card px-3 active:bg-muted"
    >
      <Text className={value ? "text-base" : "text-base text-muted-foreground"}>
        {value ? formatDate(value) : t("Pick a date")}
      </Text>
      <Icon as={Calendar} color="muted-foreground" size={16} />
    </Pressable>
  );
}
