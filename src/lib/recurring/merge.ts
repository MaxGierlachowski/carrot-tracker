/**
 * Pure planning for two manual corrections of recurring series: adding a
 * booking the matcher missed, and merging two series that are really one.
 *
 * Both have to avoid counting one payment twice. A series fills a due date it
 * sees no booking for with a generated placeholder; once the real booking
 * joins the series, that placeholder stands for the same payment and goes.
 */
import { daysBetween } from "@/lib/dates";
import { bestKeySimilarity, merchantKey } from "@/lib/merchantKey";
import type { Id } from "@/shared/types";

export interface SeriesRowLike {
  id: Id;
  date: string;
  generated?: boolean;
  synced?: boolean;
  reconciled: boolean;
}

/** A row the series made up and no booking ever confirmed. */
export const isPlaceholder = (r: SeriesRowLike): boolean =>
  Boolean(r.generated) && !r.synced && !r.reconciled;

const near = (a: string, b: string, tolerance: number) => Math.abs(daysBetween(a, b)) <= tolerance;

/**
 * The placeholder a booking on `date` replaces: the nearest one within the
 * tolerance, if any.
 */
export function placeholderFor(
  rows: readonly SeriesRowLike[],
  date: string,
  tolerance: number,
): SeriesRowLike | null {
  const candidates = rows
    .filter((r) => isPlaceholder(r) && near(r.date, date, tolerance))
    .sort((a, b) => Math.abs(daysBetween(a.date, date)) - Math.abs(daysBetween(b.date, date)));
  return candidates[0] ?? null;
}

export interface MergePlan {
  /** Placeholders of either series that a row of the other already accounts for. */
  remove: Id[];
  /** Rows of the merged series that join the surviving one. */
  move: Id[];
  /** Real rows sharing a date with a real row of the survivor: kept, but standalone. */
  detach: Id[];
}

/**
 * How the rows of `source` join `keep`. A placeholder next to a row of the
 * other series is the same payment counted twice and is removed; a real
 * booking always survives. One series holds one row per date, so a real row
 * whose date is taken stays as a single booking instead.
 */
export function planMerge(
  keep: readonly SeriesRowLike[],
  source: readonly SeriesRowLike[],
  tolerance: number,
): MergePlan {
  const remove = new Set<Id>();
  const move: Id[] = [];
  const detach: Id[] = [];

  for (const s of source) {
    if (isPlaceholder(s)) {
      if (keep.some((k) => !remove.has(k.id) && near(k.date, s.date, tolerance))) {
        remove.add(s.id);
      } else {
        move.push(s.id);
      }
      continue;
    }
    const replaced = placeholderFor(
      keep.filter((k) => !remove.has(k.id)),
      s.date,
      tolerance,
    );
    if (replaced) remove.add(replaced.id);
    const taken = keep.some((k) => !remove.has(k.id) && k.date === s.date);
    (taken ? detach : move).push(s.id);
  }

  return { remove: [...remove], move, detach };
}

/** Aliases are capped so a long-lived series does not grow without bound. */
const MAX_ALIASES = 20;

/** Below this payee similarity a name is new enough to remember. */
const KNOWN_PAYEE = 0.8;

/**
 * The series' payee aliases after learning `names`: each name the series does
 * not already recognise is added, newest last.
 */
export function withAliases(
  description: string,
  aliases: readonly string[],
  names: readonly string[],
): string[] {
  const out = [...aliases];
  for (const raw of names) {
    const name = raw.trim();
    const key = merchantKey(name);
    if (!name || !key) continue;
    const known = [description, ...out].map(merchantKey).filter(Boolean);
    if (bestKeySimilarity(key, known) >= KNOWN_PAYEE) continue;
    out.push(name);
  }
  return out.slice(-MAX_ALIASES);
}
