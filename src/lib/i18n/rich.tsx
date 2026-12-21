import { Fragment, type ReactNode } from "react";

import { type Message, t } from "@/lib/i18n";

/**
 * A translated sentence with elements in it, so each language can place them
 * where its word order wants: `tRich("Press {key} to add", { key: <Kbd>N</Kbd> })`.
 */
export function tRich(text: string | Message, slots: Record<string, ReactNode>): ReactNode[] {
  return t(text)
    .split(/\{(\w+)\}/)
    .map((part, index) => <Fragment key={index}>{index % 2 ? slots[part] : part}</Fragment>);
}
