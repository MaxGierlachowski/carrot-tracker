import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";

import { errorMessage } from "@/lib/api-client";
import { checkEmailText, signUp, signUpProblem } from "@/lib/signUp";
import type { AuthUser } from "@/shared/types";

import { SafeAreaView } from "~/components/SafeAreaView";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Field, Input } from "~/components/ui/input";
import { Segmented } from "~/components/ui/segmented";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { session, useSession } from "~/lib/session";

type Mode = "signin" | "signup";

const modes: { value: Mode; label: string }[] = [
  { value: "signin", label: "Sign in" },
  { value: "signup", label: "Create account" },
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
      setSentTo(email.trim());
    } catch (err) {
      setError(errorMessage(err, "The account could not be created. Try again."));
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
      if (!session.isSignedIn()) setError("The server did not start a session. Check the address.");
    } catch (err) {
      setError(errorMessage(err, "Could not sign in"));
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
              Sign in with your Carrot Tracker account.
            </Text>
          </View>

          {sentTo ? (
            <Card className="gap-4 p-5">
              <Text variant="heading">Check your email</Text>
              <Text className="text-sm text-muted-foreground">{checkEmailText(sentTo)}</Text>
              <Button
                variant="outline"
                onPress={() => {
                  setSentTo(null);
                  setMode("signin");
                  setPassword("");
                  setRepeat("");
                }}
              >
                Back to sign in
              </Button>
            </Card>
          ) : (
            <Card className="gap-4 p-5">
              <Segmented
                label="Sign in or create an account"
                value={mode}
                options={modes}
                onChange={(next) => {
                  setMode(next);
                  setError(null);
                }}
              />
              <Field label="Email">
                <Input
                  value={email}
                  onChangeText={setEmail}
                  accessibilityLabel="Email"
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  placeholder="you@example.com"
                />
              </Field>
              <Field label="Password">
                <Input
                  value={password}
                  onChangeText={setPassword}
                  accessibilityLabel="Password"
                  secureTextEntry
                  autoComplete={mode === "signin" ? "password" : "new-password"}
                  textContentType={mode === "signin" ? "password" : "newPassword"}
                  onSubmitEditing={mode === "signin" ? submit : undefined}
                />
              </Field>
              {mode === "signup" && (
                <Field label="Repeat password" hint="At least 8 characters.">
                  <Input
                    value={repeat}
                    onChangeText={setRepeat}
                    accessibilityLabel="Repeat password"
                    secureTextEntry
                    autoComplete="new-password"
                    textContentType="newPassword"
                    onSubmitEditing={createAccount}
                  />
                </Field>
              )}
              {isServerOpen ? (
                <Field label="Server" hint="The address you open Carrot Tracker at in the browser.">
                  <Input
                    value={server}
                    onChangeText={setServer}
                    accessibilityLabel="Server address"
                    autoCapitalize="none"
                    keyboardType="url"
                  />
                </Field>
              ) : (
                <Pressable accessibilityRole="button" onPress={() => setIsServerOpen(true)}>
                  <Text variant="caption">Server: {serverUrl}. Change</Text>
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
                {mode === "signin" ? "Sign in" : "Create account"}
              </Button>
            </Card>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
