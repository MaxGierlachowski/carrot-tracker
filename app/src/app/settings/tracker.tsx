import { t } from "@/lib/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { LogOut, Mail, User } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { formatDate } from "@/lib/format";
import type { Invitation, TrackerMember } from "@/shared/types";

import { Divider, ListRow } from "~/components/ListRow";
import { Page } from "~/components/Page";
import { ErrorState, LoadingRows } from "~/components/States";
import { Button } from "~/components/ui/button";
import { Card, CardHeader } from "~/components/ui/card";
import { Field, Input } from "~/components/ui/input";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { confirm, notify, notifyError } from "~/lib/feedback";
import { useCurrentTracker } from "~/lib/queries";
import { useSession } from "~/lib/session";

interface MembersResponse {
  members: TrackerMember[];
  invitations: Invitation[];
  isOwner: boolean;
}

/** Settings · General and Members: the tracker, who is in it, invitations, leaving. */
export default function TrackerSettings() {
  const { tracker, isOwner } = useCurrentTracker();
  const { user } = useSession();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const trackerId = tracker?.id ?? "";

  const members = useQuery({
    queryKey: ["members", trackerId],
    queryFn: () => api.get<MembersResponse>(`/api/trackers/${trackerId}/members`),
    enabled: Boolean(trackerId),
  });
  const refresh = () => members.refetch();

  const invite = useMutation({
    mutationFn: () => api.post(`/api/trackers/${trackerId}/invite`, { email: email.trim() }),
    onSuccess: () => {
      notify(t("Invitation sent to {email}", { email: email.trim() }));
      setEmail("");
      refresh();
    },
    onError: (err) => notifyError(err),
  });

  const act = async (run: () => Promise<unknown>, done: string) => {
    try {
      await run();
      notify(done);
      refresh();
    } catch (err) {
      notifyError(err);
    }
  };

  const removeMember = async (member: TrackerMember) => {
    const ok = await confirm({
      title: t("Remove {name}?", { name: member.name || member.email }),
      message: t("They lose access to this tracker. Their bookings stay."),
      confirmLabel: t("Remove"),
      isDestructive: true,
    });
    if (ok) {
      await act(
        () => api.delete(`/api/trackers/${trackerId}/members?userId=${member.userId}`),
        t("Member removed"),
      );
    }
  };

  const cancelInvite = async (invitation: Invitation) => {
    const ok = await confirm({
      title: t("Cancel the invitation to {email}?", {
        email: invitation.invitedEmail,
      }),
      confirmLabel: t("Cancel invitation"),
      isDestructive: true,
    });
    if (ok)
      await act(() => api.delete(`/api/invitations/${invitation.id}`), t("Invitation cancelled"));
  };

  const leave = async () => {
    const ok = await confirm({
      title: t("Leave {name}?", { name: tracker?.name }),
      message: t("You lose access until the owner invites you again."),
      confirmLabel: t("Leave"),
      isDestructive: true,
    });
    if (!ok) return;
    try {
      await api.post(`/api/trackers/${trackerId}/leave`);
      await queryClient.resetQueries();
      router.back();
    } catch (err) {
      notifyError(err);
    }
  };

  if (!tracker || members.isLoading) return <LoadingRows />;
  if (members.error) return <ErrorState error={members.error} onRetry={refresh} />;
  const { members: people = [], invitations = [] } = members.data ?? {};

  return (
    <Page onRefresh={refresh} isRefreshing={members.isRefetching}>
      <Card>
        <CardHeader
          title={t("Tracker")}
          description={t("The tracker you are working in right now.")}
        />
        <Divider />
        <ListRow
          label={tracker.name}
          description={isOwner ? t("You are the owner") : t("You are a member")}
        />
        <Text className="px-4 pb-4 text-sm text-muted-foreground">
          {isOwner
            ? t(
                "As the owner you invite members, connect banks, set up AI categorization and manage the data of this tracker.",
              )
            : t(
                "As a member you can see, add and edit every booking in this tracker. The owner manages members, AI and data.",
              )}
        </Text>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader
          title={t("Members")}
          description={t("{count} with access", { count: people.length })}
        />
        {people.map((member) => (
          <View key={member.userId}>
            <Divider />
            <ListRow
              icon={User}
              label={member.name || member.email}
              description={[
                member.role === "owner" ? t("Owner") : t("Member"),
                t("joined {date}", { date: formatDate(member.joined) }),
                ...(member.userId === user?.id ? [t("you")] : []),
              ].join(" · ")}
              trailing={
                isOwner && member.role !== "owner" ? (
                  <Button variant="ghost" size="sm" onPress={() => removeMember(member)}>
                    {t("Remove")}
                  </Button>
                ) : undefined
              }
            />
          </View>
        ))}
      </Card>

      {isOwner && (
        <Card className="overflow-hidden">
          <CardHeader
            title={t("Invite someone")}
            description={t("They get an email and join once they accept.")}
          />
          <View className="gap-3 px-5 pb-5">
            <Field label={t("Email")}>
              <Input
                value={email}
                onChangeText={setEmail}
                placeholder={t("name@example.com")}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
              />
            </Field>
            <Button
              icon={Mail}
              isLoading={invite.isPending}
              disabled={!email.includes("@")}
              onPress={() => invite.mutate()}
            >
              {t("Send invitation")}
            </Button>
          </View>
          {invitations.map((invitation) => (
            <View key={invitation.id}>
              <Divider />
              <ListRow
                icon={Mail}
                label={invitation.invitedEmail}
                description={t("Pending · expires {date}", {
                  date: formatDate(invitation.expiresAt),
                })}
                trailing={
                  <View className="flex-row">
                    <Button
                      variant="ghost"
                      size="sm"
                      onPress={() =>
                        act(
                          () => api.post(`/api/invitations/${invitation.id}/resend`),
                          t("Invitation sent again"),
                        )
                      }
                    >
                      {t("Resend")}
                    </Button>
                    <Button variant="ghost" size="sm" onPress={() => cancelInvite(invitation)}>
                      {t("Cancel")}
                    </Button>
                  </View>
                }
              />
            </View>
          ))}
        </Card>
      )}

      {!isOwner && (
        <Button variant="outline" icon={LogOut} onPress={leave}>
          {t("Leave this tracker")}
        </Button>
      )}
    </Page>
  );
}
