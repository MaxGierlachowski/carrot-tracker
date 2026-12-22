import { useHeaderHeight } from "expo-router/react-navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react-native";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, ScrollView, type ScrollViewInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { formatDateTime } from "@/lib/format";
import { t } from "@/lib/i18n";
import { sendSupportMessage, supportGreeting, supportIntro, supportMaxLength } from "@/lib/support";

import { ErrorState } from "~/components/States";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { notifyError } from "~/lib/feedback";
import { useSupportMessages } from "~/lib/queries";
import { cn } from "~/lib/utils";

interface BubbleProps {
  text: string;
  isFromTeam: boolean;
  /** Who and when, below the text. */
  caption: string;
}

function Bubble({ text, isFromTeam, caption }: BubbleProps) {
  return (
    <View className={cn("max-w-[85%] gap-1", isFromTeam ? "self-start" : "items-end self-end")}>
      <View
        className={cn(
          "rounded-xl px-4 py-2.5",
          isFromTeam ? "rounded-bl-sm bg-muted" : "rounded-br-sm bg-primary",
        )}
      >
        <Text selectable className={cn("text-sm", !isFromTeam && "text-primary-foreground")}>
          {text}
        </Text>
      </View>
      <Text variant="caption">{caption}</Text>
    </View>
  );
}

/** The web's support chat. */
export default function Support() {
  const queryClient = useQueryClient();
  const { data: messages = [], error, refetch } = useSupportMessages();
  const [text, setText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();

  const send = async () => {
    setIsSending(true);
    try {
      queryClient.setQueryData(["support", "messages"], await sendSupportMessage(api, text));
      setText("");
    } catch (err) {
      notifyError(err);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      className="flex-1 bg-background"
    >
      <ScrollView
        ref={scroll}
        className="flex-1"
        contentContainerClassName="gap-4 px-4 pt-2 pb-6"
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
      >
        <Text className="text-sm text-muted-foreground">{t(supportIntro)}</Text>
        {error && messages.length === 0 ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : (
          <>
            <Bubble text={t(supportGreeting)} isFromTeam caption="Carrot Tracker" />
            {messages.map((m) => (
              <Bubble
                key={m.id}
                text={m.text}
                isFromTeam={m.isFromTeam}
                caption={[m.author, formatDateTime(m.sentAt)].filter(Boolean).join(" · ")}
              />
            ))}
          </>
        )}
      </ScrollView>
      <View
        className="flex-row items-end gap-2 border-t border-border bg-card px-4 pt-3"
        style={{ paddingBottom: Math.max(insets.bottom, 12) }}
      >
        <Input
          value={text}
          onChangeText={setText}
          multiline
          maxLength={supportMaxLength}
          accessibilityLabel={t("Message")}
          placeholder={t("Write a message")}
          className="h-auto max-h-32 min-h-11 flex-1 py-2.5"
        />
        <Button
          size="icon"
          icon={Send}
          accessibilityLabel={t("Send")}
          isLoading={isSending}
          disabled={!text.trim()}
          onPress={send}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
