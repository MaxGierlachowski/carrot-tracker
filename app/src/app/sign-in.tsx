import { type Message, msg, t } from "@/lib/i18n";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";

import { errorMessage } from "@/lib/api-client";
import { checkEmailMessage, signUp, signUpProblem } from "@/lib/signUp";
import type { AuthUser } from "@/shared/types";

import { SafeAreaView } from "~/components/SafeAreaView";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Field, Input } from "~/components/ui/input";
import { Segmented } from "~/components/ui/segmented";
import { Text } from "~/components/ui/text";
import { track } from "~/lib/analytics";
import { api } from "~/lib/api";
import { session, useSession } from "~/lib/session";

type Mode = "signin" | "signup";

const modes: { value: Mode; label: Message }[] = [
  { value: "signin", label: msg("Sign in") },
  { value: "signup", label: msg("Create account") },
];

/** Sign in with the web account, or create one. The server sets the same cookies it gives a browser. */
export default function SignIn() {
  const { serverUrl } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [server, setServer] = useState(serverUrl);
  const [isServerOpen, setIsServerOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("signin");
  const [repeat, setRepeat] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);

  const createAccount = async () => {
    const problem = signUpProblem(email.trim(), password, repeat);
    if (problem) return setError(problem.message);
    setError(null);
    setIsSubmitting(true);
    session.setServerUrl(server);
    try {
      await signUp(api, email.trim(), password);
      track("signed_up");
      setSentTo(email.trim());
    } catch (err) {
      setError(errorMessage(err, t("The account could not be created. Try again.")));
    } finally {
      setIsSubmitting(false);
    }
  };

  const submit = async () => {
    setError(null);
    setIsSubmitting(true);
    session.setServerUrl(server);
    try {
      const { user } = await api.post<{ user: AuthUser }>("/api/auth/login", {
        email: email.trim(),
        password,
      });
      session.setUser(user);
      if (session.isSignedIn()) track("signed_in");
      else setError(t("The server did not start a session. Check the address."));
    } catch (err) {
      setError(errorMessage(err, t("Could not sign in")));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerClassName="flex-grow justify-center gap-6 px-5 py-10"
          keyboardShouldPersistTaps="handled"
        >
          <View className="items-center gap-3">
            <Text className="text-5xl">🥕</Text>
            <Text variant="title" className="text-center">
              Carrot Tracker
            </Text>
            <Text className="text-center text-sm text-muted-foreground">
              {t("Sign in with your Carrot Tracker account.")}
            </Text>
          </View>

          {sentTo ? (
            <Card className="gap-4 p-5">
              <Text variant="heading">{t("Check your email")}</Text>
              <Text className="text-sm text-muted-foreground">
                {t(checkEmailMessage, { email: sentTo })}
              </Text>
              <Button
                variant="outline"
                onPress={() => {
                  setSentTo(null);
                  setMode("signin");
                  setPassword("");
                  setRepeat("");
                }}
              >
                {t("Back to sign in")}
              </Button>
            </Card>
          ) : (
            <Card className="gap-4 p-5">
              <Segmented
                label={t("Sign in or create an account")}
                value={mode}
                options={modes}
                onChange={(next) => {
                  setMode(next);
                  setError(null);
                }}
              />
              <Field label={t("Email")}>
                <Input
                  value={email}
                  onChangeText={setEmail}
                  accessibilityLabel={t("Email")}
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  placeholder={t("you@example.com")}
                />
              </Field>
              <Field label={t("Password")}>
                <Input
                  value={password}
                  onChangeText={setPassword}
                  accessibilityLabel={t("Password")}
                  secureTextEntry
                  autoComplete={mode === "signin" ? "password" : "new-password"}
                  textContentType={mode === "signin" ? "password" : "newPassword"}
                  onSubmitEditing={mode === "signin" ? submit : undefined}
                />
              </Field>
              {mode === "signup" && (
                <Field label={t("Repeat password")} hint={t("At least 8 characters.")}>
                  <Input
                    value={repeat}
                    onChangeText={setRepeat}
                    accessibilityLabel={t("Repeat password")}
                    secureTextEntry
                    autoComplete="new-password"
                    textContentType="newPassword"
                    onSubmitEditing={createAccount}
                  />
                </Field>
              )}
              {isServerOpen ? (
                <Field
                  label={t("Server")}
                  hint={t("The address you open Carrot Tracker at in the browser.")}
                >
                  <Input
                    value={server}
                    onChangeText={setServer}
                    accessibilityLabel={t("Server address")}
                    autoCapitalize="none"
                    keyboardType="url"
                  />
                </Field>
              ) : (
                <Pressable accessibilityRole="button" onPress={() => setIsServerOpen(true)}>
                  <Text variant="caption">{t("Server: {serverUrl}. Change", { serverUrl })}</Text>
                </Pressable>
              )}
              {error && (
                <View accessibilityRole="alert" className="rounded-md bg-expense-soft p-3">
                  <Text className="text-sm text-expense">{error}</Text>
                </View>
              )}
              <Button
                size="lg"
                onPress={mode === "signin" ? submit : createAccount}
                isLoading={isSubmitting}
                disabled={!email || !password}
              >
                {mode === "signin" ? t("Sign in") : t("Create account")}
              </Button>
            </Card>
          )}

          <View className="gap-2">
            <Button
              variant="outline"
              size="lg"
              onPress={() => {
                // Tracked before the demo starts: inside it nothing leaves the device.
                track("demo_started");
                session.startDemo();
              }}
            >
              {t("Try the demo")}
            </Button>
            <Text variant="caption" className="text-center">
              {t("Sample data, no account needed.")}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
