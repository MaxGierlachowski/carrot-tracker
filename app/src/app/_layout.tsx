import { restoreLanguagePreference, useLanguage } from "~/lib/languagePreference";
import { msg, t } from "@/lib/i18n";
import "../global.css";

import { QueryClientProvider } from "@tanstack/react-query";
import { useScreenViews } from "@mxgi/app-kit/screens";
import { type ErrorBoundaryProps, Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { View } from "react-native";

import { screens } from "@/lib/navigation";

import { AnalyticsConsent } from "~/components/AnalyticsConsent";
import { AppUpdates } from "~/components/AppUpdates";
import { Button } from "~/components/ui/button";
import { Text } from "~/components/ui/text";
import { startAnalytics, track } from "~/lib/analytics";
import { resetFilters } from "~/lib/filters";
import { queryClient } from "~/lib/queryClient";
import { session, useSession } from "~/lib/session";
import { restoreThemePreference } from "~/lib/themePreference";
import { useColors, useIsDark } from "~/lib/theme";

// A link straight to a pushed screen still has the tabs underneath, so Back returns to them.
export const unstable_settings = { initialRouteName: "(tabs)" };

SplashScreen.preventAutoHideAsync().catch(() => {});

// Screens pushed over the tabs, with the native header and its back button.
const pushed = [
  ["recurring/index", screens.recurring.label],
  ["recurring/new", msg("New series")],
  ["recurring/[id]", msg("Edit series")],
  ["trips/index", screens.trips.label],
  ["trips/[id]", msg("Trip")],
  ["budgets/index", screens.budgets.label],
  ["budgets/[id]", msg("Budget")],
  ["category/[name]", msg("Category")],
  ["import", screens.import.label],
  ["bank", screens.bank.label],
  ["settings/tracker", msg("General and members")],
  ["settings/accounts", screens.accounts.label],
  ["settings/ai", screens.ai.label],
  ["settings/claude", screens.mcp.label],
  ["settings/admin", screens.admin.label],
  ["settings/account", screens.account.label],
  ["support", screens.support.label],
] as const;

/** A crash while rendering shows a message with retry instead of closing the app. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View className="flex-1 justify-center gap-4 bg-background px-6">
      <Text variant="heading">{t("Something went wrong")}</Text>
      <Text selectable className="text-sm text-muted-foreground">
        {error.message}
      </Text>
      <Button onPress={retry}>{t("Try again")}</Button>
    </View>
  );
}

/** The screens. Mounted anew when the language changes, so every title follows. */
function Navigator({ isSignedIn }: { isSignedIn: boolean }) {
  const colors = useColors();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.foreground,
        headerTitleStyle: { fontFamily: "Geist", fontWeight: "600" },
        headerShadowVisible: false,
      }}
    >
      <Stack.Protected guard={isSignedIn} redirectTo="/sign-in">
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="add"
          options={{ presentation: "modal", headerShown: true, title: t("Add transaction") }}
        />
        <Stack.Screen
          name="transaction/[id]"
          options={{ presentation: "modal", headerShown: true, title: t("Transaction") }}
        />
        <Stack.Screen
          name="transaction/convert"
          options={{ presentation: "modal", headerShown: true, title: t("Make recurring") }}
        />
        {pushed.map(([name, title]) => (
          <Stack.Screen key={name} name={name} options={{ headerShown: true, title: t(title) }} />
        ))}
        <Stack.Screen name="bank-callback" />
      </Stack.Protected>
      <Stack.Protected guard={!isSignedIn}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Screen name="demo" />
    </Stack>
  );
}

/** Screen views and, on the first start, the question whether usage data may be sent. */
function Analytics() {
  useScreenViews(track);
  return <AnalyticsConsent />;
}

export default function RootLayout() {
  const { isLoaded, jar } = useSession();
  const isDark = useIsDark();
  const language = useLanguage();

  useEffect(() => {
    session.load();
    restoreThemePreference();
    restoreLanguagePreference();
  }, []);

  useEffect(() => {
    if (isLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [isLoaded]);

  // After the session, so the first start can tell a new install from an update.
  useEffect(() => (isLoaded ? startAnalytics() : undefined), [isLoaded]);

  // Signing out leaves nothing of the previous account in memory.
  const isSignedIn = Boolean(jar.pb_auth);
  useEffect(() => {
    if (isSignedIn) return;
    queryClient.clear();
    resetFilters();
  }, [isSignedIn]);

  if (!isLoaded) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Navigator key={language} isSignedIn={isSignedIn} />
      <Analytics />
      <AppUpdates />
    </QueryClientProvider>
  );
}
