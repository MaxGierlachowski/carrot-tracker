import type { ReactNode } from "react";
import { RefreshControl, ScrollView } from "react-native";

import { useColors } from "~/lib/theme";

interface PageProps {
  children: ReactNode;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

/** A pushed screen below a native header: scrolls, pulls to refresh, keeps taps with the keyboard up. */
export function Page({ children, onRefresh, isRefreshing = false }: PageProps) {
  const colors = useColors();
  return (
    <ScrollView
      className="bg-background"
      contentContainerClassName="gap-4 px-4 pt-2 pb-12"
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh && (
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={colors.brand}
            colors={[colors.brand]}
          />
        )
      }
    >
      {children}
    </ScrollView>
  );
}
