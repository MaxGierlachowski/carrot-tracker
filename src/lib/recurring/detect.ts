/**
 * Finds recurring payments nobody has set up as a series yet.
 *
 * Rows are grouped by payee (merchant key) and direction, split by amount so
 * two subscriptions at one merchant stay apart, and a group becomes a
 * suggestion when its gaps fit a cadence -- weekly up to yearly -- and its
 * amounts stay within a band. Nothing here writes; the caller decides.
 */
import { daysBetween, shiftDays } from "../dates";
import { keySimilarity, merchantKey } from "../merchantKey";
import { parts } from "./dates";
import { type Frequency, nextOccurrence, schedule } from "./schedule";

type Direction = "expense" | "income";

export interface DetectRow {
  id: string;
  date: string;
  amount: number;
  type: Direction;
  description: string;
  category: string;
  accountId: string | null;
}

interface Cadence {
  frequency: Frequency;
  interval: number;
  days: number;
  /** How far one gap may stray from `days`. */
  slack: number;
  label: string;
}

/** Ordered shortest first; a group takes the one its median gap fits. */
export const CADENCES: readonly Cadence[] = [
  { frequency: "weekly", interval: 1, days: 7, slack: 1, label: "weekly" },
  { frequency: "weekly", interval: 2, days: 14, slack: 2, label: "biweekly" },
  { frequency: "monthly", interval: 1, days: 30.44, slack: 4, label: "monthly" },
  { frequency: "monthly", interval: 3, days: 91.31, slack: 10, label: "quarterly" },
  { frequency: "monthly", interval: 6, days: 182.62, slack: 15, label: "half-yearly" },
  { frequency: "yearly", interval: 1, days: 365.25, slack: 20, label: "yearly" },
];

export interface Suggestion {
  /** Stable while the window holds the same rows: the oldest row's id. */
  id: string;
  merchantKey: string;
  type: Direction;
  /** The latest booking's text, a sensible series name. */
  description: string;
  frequency: Frequency;
  interval: number;
  cadence: string;
  /** Latest amount: after a price change, the new price is what to expect. */
  amount: number;
  minAmount: number;
  maxAmount: number;
  /** Day of month the payments aim for (monthly and yearly). */
  anchorDay: number | null;
  category: string;
  accountId: string | null;
  confidence: number;
  occurrences: number;
  firstDate: string;
  lastDate: string;
  nextExpectedDate: string | null;
  transactionIds: string[];
}

export interface KnownSeries {
  type: Direction;
  description: string;
  amount: number;
}

export interface Dismissal {
  type: Direction;
  merchantKey: string;
  amount: number;
}

export interface DetectOptions {
  today: string;
  /** Payees the user already has a series for. */
  series?: readonly KnownSeries[];
  /** Suggestions the user turned down. */
  dismissed?: readonly Dismissal[];
}

/** How far apart two amounts of the same subscription can be. */
const band = (amount: number): number => Math.max(2, amount * 0.1);

const median = (values: readonly number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

const mostCommon = <T>(values: readonly T[]): T => {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
};

/** Splits a payee's rows into amount clusters: neighbours within the band join. */
function clusterByAmount(rows: DetectRow[]): DetectRow[][] {
  const sorted = [...rows].sort((a, b) => a.amount - b.amount);
  const clusters: DetectRow[][] = [];
  for (const row of sorted) {
    const current = clusters[clusters.length - 1];
    const last = current?.[current.length - 1];
    if (current && last && row.amount - last.amount <= band(last.amount)) current.push(row);
    else clusters.push([row]);
  }
  return clusters;
}

function fitCadence(gaps: readonly number[]): Cadence | null {
  const m = median(gaps);
  let best: Cadence | null = null;
  for (const c of CADENCES) {
    if (Math.abs(m - c.days) > c.slack) continue;
    if (!best || Math.abs(m - c.days) < Math.abs(m - best.days)) best = c;
  }
  return best;
}

/** Scores one amount cluster; null when it is not a recurring payment. */
function evaluate(rows: DetectRow[], key: string, today: string): Suggestion | null {
  const byDate = [...rows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const gaps: number[] = [];
  for (let i = 1; i < byDate.length; i++) {
    gaps.push(daysBetween(byDate[i - 1]!.date, byDate[i]!.date));
  }
  if (!gaps.length) return null;

  const cadence = fitCadence(gaps);
  if (!cadence) return null;
  const minRows = cadence.frequency === "yearly" ? 2 : 3;
  if (byDate.length < minRows) return null;

  // Every gap one period, or two with a payment missing; most must be one.
  const fits = gaps.filter((g) => Math.abs(g - cadence.days) <= cadence.slack).length;
  const fitsWithSkip = gaps.filter((g) => Math.abs(g - 2 * cadence.days) <= cadence.slack).length;
  if (fits / gaps.length < 0.6 || (fits + fitsWithSkip) / gaps.length < 0.8) return null;

  // Supermarket visits chain into wide amount clusters; subscriptions do not.
  const amounts = byDate.map((r) => r.amount);
  const mid = median(amounts);
  const range = Math.max(...amounts) - Math.min(...amounts);
  const allowed = Math.max(3, mid * 0.3);
  if (range > allowed) return null;

  // Too many rows for the cadence: something more frequent shares the payee.
  const first = byDate[0]!;
  const last = byDate[byDate.length - 1]!;
  const span = daysBetween(first.date, last.date);
  if (byDate.length > (span / cadence.days + 1) * 1.25 + 1) return null;

  // A payment that stopped is not worth suggesting.
  if (daysBetween(last.date, today) > cadence.days * 1.5 + cadence.slack) return null;

  const anchorDay =
    cadence.frequency === "monthly" || cadence.frequency === "yearly"
      ? Math.round(median(byDate.map((r) => parts(r.date).day)))
      : null;
  const s = schedule({
    frequency: cadence.frequency,
    interval: cadence.interval,
    startDate: first.date,
    anchorDay,
  });
  // The next date after the latest payment's own slot: a payment that came a
  // few days early has already covered the nominal date right after it.
  const nextExpectedDate = nextOccurrence(s, shiftDays(last.date, cadence.slack));

  const regularity = fits / gaps.length;
  const stability = 1 - range / allowed;
  let confidence = 50 + Math.min(byDate.length, 8) * 4 + regularity * 10 + stability * 8;
  if (byDate.length < 3) confidence = Math.min(confidence, 60);

  return {
    id: first.id,
    merchantKey: key,
    type: first.type,
    description: last.description,
    frequency: cadence.frequency,
    interval: cadence.interval,
    cadence: cadence.label,
    amount: last.amount,
    minAmount: Math.min(...amounts),
    maxAmount: Math.max(...amounts),
    anchorDay,
    category: mostCommon(byDate.map((r) => r.category)),
    accountId: mostCommon(byDate.map((r) => r.accountId)),
    confidence: Math.min(99, Math.round(confidence)),
    occurrences: byDate.length,
    firstDate: first.date,
    lastDate: last.date,
    nextExpectedDate,
    transactionIds: byDate.map((r) => r.id),
  };
}

function isKnown(s: Suggestion, series: readonly KnownSeries[]): boolean {
  return series.some(
    (k) =>
      k.type === s.type &&
      keySimilarity(merchantKey(k.description), s.merchantKey) >= 0.8 &&
      Math.abs(k.amount - s.amount) <= Math.max(band(s.amount), s.maxAmount - s.minAmount),
  );
}

function isDismissed(s: Suggestion, dismissed: readonly Dismissal[]): boolean {
  return dismissed.some(
    (d) =>
      d.type === s.type &&
      d.merchantKey === s.merchantKey &&
      Math.abs(d.amount - s.amount) <= Math.max(2, s.amount * 0.2),
  );
}

/**
 * Recurring-payment suggestions from rows that belong to no series, best
 * first. Callers pass only rows that may be suggested: no series members, no
 * transfers between own accounts.
 */
export function detectRecurring(rows: readonly DetectRow[], opts: DetectOptions): Suggestion[] {
  const groups = new Map<string, DetectRow[]>();
  for (const row of rows) {
    if (row.date > opts.today) continue;
    const key = merchantKey(row.description);
    if (!key) continue;
    const id = `${row.type}|${key}`;
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }

  const out: Suggestion[] = [];
  for (const [id, members] of groups) {
    const key = id.slice(id.indexOf("|") + 1);
    for (const cluster of clusterByAmount(members)) {
      const s = evaluate(cluster, key, opts.today);
      if (!s) continue;
      if (isKnown(s, opts.series ?? []) || isDismissed(s, opts.dismissed ?? [])) continue;
      out.push(s);
    }
  }
  return out.sort((a, b) => b.confidence - a.confidence || b.amount - a.amount);
}
