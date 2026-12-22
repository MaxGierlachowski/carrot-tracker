import { type Href, Redirect, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";

import { session, useSession } from "~/lib/session";

/** `carrottracker://demo` starts the demo; `?screen=budgets` opens it on that screen. */
export default function Demo() {
  const { screen = "" } = useLocalSearchParams<{ screen?: string }>();
  const { jar } = useSession();

  useEffect(() => {
    // Someone signed in keeps their own account.
    if (!session.isSignedIn()) session.startDemo();
  }, []);

  return jar.pb_auth ? <Redirect href={`/${screen}` as Href} /> : null;
}
