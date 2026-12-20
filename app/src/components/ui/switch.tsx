import { Switch as RNSwitch, type SwitchProps } from "react-native";

import { useColors } from "~/lib/theme";

/** The platform switch in the app's colours. */
export function Switch(props: SwitchProps) {
  const colors = useColors();
  return (
    <RNSwitch
      trackColor={{ false: colors.input, true: colors.brand }}
      thumbColor={colors.card}
      {...props}
    />
  );
}
