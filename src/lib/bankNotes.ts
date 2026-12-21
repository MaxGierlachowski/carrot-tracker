/**
 * What went wrong or was left out in a bank sync. Syncs also run in the
 * background, where nobody's language is known, so the notes are stored in
 * English, one per line, and translated when they are shown.
 */
import { type Message, msg, t } from "@/lib/i18n";

export const limitedNote = msg(
  "{name}: the bank only returned bookings from {start} on, not from {wanted}",
);
export const foreignNote = msg("{count} booking(s) in another currency were skipped");

const templates = [
  limitedNote,
  foreignNote,
  msg("Connection is {status}"),
  msg("Enable Banking answered {status}"),
  msg(
    "The bank returned more than {count} pages of transactions since {date}. Choose a later start date.",
  ),
];

/** The English note to store. */
export function fillNote(note: Message, params: Record<string, string | number>): string {
  return String(note).replace(/\{(\w+)\}/g, (_, name: string) => String(params[name]));
}

function translateNote(note: string): string {
  for (const template of templates) {
    const pattern = String(template)
      .replace(/[()]/g, "\\$&")
      .replace(/\{(\w+)\}/g, "(?<$1>.+)");
    const match = note.match(new RegExp(`^${pattern}$`));
    if (match) return t(template, match.groups);
  }
  return t(note);
}

/** A stored note in the current language. A bank's own words stay as they are. */
export function bankNote(stored: string): string {
  return stored.split("\n").map(translateNote).join(". ");
}
