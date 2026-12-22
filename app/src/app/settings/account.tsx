import { useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { deleteAccount, deletionLines, loadDeletionPreview } from "@/lib/accountDeletion";
import { t } from "@/lib/i18n";

import { Page } from "~/components/Page";
import { ErrorState } from "~/components/States";
import { Button } from "~/components/ui/button";
import { Card, CardHeader } from "~/components/ui/card";
import { Field, Input } from "~/components/ui/input";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { confirm, notify, notifyError } from "~/lib/feedback";
import { session, useSession } from "~/lib/session";

/** Settings · Your account: who is signed in, and deleting the account. */
export default function Account() {
  const { user } = useSession();
  const [password, setPassword] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const preview = useQuery({
    queryKey: ["account-deletion"],
    queryFn: () => loadDeletionPreview(api),
  });

  const remove = async () => {
    const ok = await confirm({
      title: t("Delete your account?"),
      message: t("This cannot be undone."),
      confirmLabel: t("Delete account"),
      isDestructive: true,
    });
    if (!ok) return;
    setIsDeleting(true);
    try {
      await deleteAccount(api, password);
      notify(t("Your account is deleted."));
      session.signOut();
    } catch (err) {
      notifyError(err);
      setIsDeleting(false);
    }
  };

  return (
    <Page onRefresh={() => preview.refetch()} isRefreshing={preview.isRefetching}>
      <Card className="border-destructive">
        <CardHeader
          title={t("Delete account")}
          description={t(
            "Deletes the account {email} for good, with its bank connections and access tokens.",
            { email: user?.email ?? "" },
          )}
        />
        <View className="gap-3 px-5 pb-5">
          {preview.isError && (
            <ErrorState error={preview.error} onRetry={() => preview.refetch()} />
          )}
          {preview.data &&
            deletionLines(preview.data).map((line) => (
              <Text key={line} className="text-sm">
                {`•  ${line}`}
              </Text>
            ))}
          <Field label={t("Password")} hint={t("Enter your password to confirm.")}>
            <Input
              value={password}
              onChangeText={setPassword}
              accessibilityLabel={t("Password")}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="password"
              textContentType="password"
            />
          </Field>
          <Button
            variant="destructive"
            icon={Trash2}
            isLoading={isDeleting}
            disabled={!preview.data || !password}
            onPress={remove}
          >
            {t("Delete account")}
          </Button>
        </View>
      </Card>
    </Page>
  );
}
