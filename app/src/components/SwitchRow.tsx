import { View } from "react-native";

import { Switch } from "./ui/switch";
import { Text } from "./ui/text";

interface SwitchRowProps {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

/** A setting that is on or off, with a line of explanation. */
export function SwitchRow({ label, hint, value, onChange }: SwitchRowProps) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="flex-1">
        <Text variant="label">{label}</Text>
        {hint && <Text variant="caption">{hint}</Text>}
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} />
    </View>
  );
}
