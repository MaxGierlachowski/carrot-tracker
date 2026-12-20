// eslint-disable-next-line no-restricted-imports -- this is the wrapper
import { SafeAreaView as NativeSafeAreaView } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";

/**
 * Uniwind styles React Native's own components only; anything else needs this
 * wrapper, or its className is silently dropped on the phone (the web build
 * still works, which hides it).
 */
export const SafeAreaView = withUniwind(NativeSafeAreaView);
