import { formatDate, parseApiDate } from "@/lib/format";

/** "today", "yesterday", "3 days ago", or the date once it is over a week old. */
export function relativeDay(value: string | null | undefined, now = new Date()): string {
  if (!value) return "";
  const date = parseApiDate(value);
  if (Number.isNaN(date.getTime())) return "";
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(date)) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return `on ${formatDate(date)}`;
}
