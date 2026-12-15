/**
 * Finds the double counting older versions left behind: a row a series
 * generated next to the real booking of the same payment.
 *
 * Two ways it happened. The old matcher scored "Netflix" against "NETFLIX
 * INTERNATIONAL B.V." two days late at 69, below its threshold of 70, so the
 * booking was added beside the projection. And converting a history to a
 * series anchored it on the earliest row, so a payment on the 16th did not
 * satisfy the 14th and a projection was generated beside it every month.
 *
 * Pure, used by the read-only audit script and the opt-in cleanup.
 */
import { keySimilarity, merchantKey } from "../merchantKey";
import { assign, type Booking, type Expectation, matchScore, seriesAmountBand } from "./match";
import { computeOccurrences, type Schedule, toleranceDays } from "./schedule";

type Direction = "expense" | "income";

export interface AuditRow {
  id: string;
  date: string;
  amount: number;
  type: Direction;
  description: string;
  category: string;
  recurringId: string | null;
  /** Booked: carries a bank id, or was reconciled against a statement. */
  posted: boolean;
}

export interface AuditTemplate {
  id: string;
  type: Direction;
  description: string;
  amount: number;
  schedule: Schedule;
  toleranceDays: number | null;
  amountTolerance: number | null;
}

export interface DuplicatePair {
  templateId: string;
  /** The generated row to remove. Never carries a bank id. */
  projected: AuditRow;
  /** The booking that survives, attached to the series. */
  posted: AuditRow;
  /** Whether the booking was outside the series (the late-Netflix case). */
  postedWasLoose: boolean;
  score: number;
}

/** A loose booking only counts as the series' payment with a recognisable payee. */
const MIN_PAYEE = 0.5;

export function findDuplicates(
  template: AuditTemplate,
  rows: readonly AuditRow[],
): DuplicatePair[] {
  const own = rows.filter((r) => r.recurringId === template.id);
  const projected = own.filter((r) => !r.posted);
  const ownPosted = own.filter((r) => r.posted);
  const templateKey = merchantKey(template.description);
  const knownKeys = [templateKey, ...ownPosted.slice(-3).map((r) => merchantKey(r.description))];
  const loose = rows.filter(
    (r) =>
      r.posted &&
      !r.recurringId &&
      r.type === template.type &&
      knownKeys.some((k) => keySimilarity(merchantKey(r.description), k) >= MIN_PAYEE),
  );
  const candidates = [...ownPosted, ...loose];
  if (!projected.length || !candidates.length) return [];

  const tolerance = toleranceDays(template.schedule, template.toleranceDays);
  const band = seriesAmountBand(
    template.amount,
    ownPosted.map((r) => r.amount),
    template.amountTolerance,
  );
  const descriptions = [template.description, ...ownPosted.slice(-3).map((r) => r.description)];
  const expectations: Expectation[] = projected.map((p) => ({
    date: p.date,
    amount: p.amount,
    type: p.type,
    descriptions,
    toleranceDays: tolerance,
    amountBand: band,
  }));

  // A booking already in the series is that series' payment whatever its text.
  const inSeries = new Set(ownPosted.map((r) => r.id));
  const pairs = assign<Booking & AuditRow, Expectation>(candidates, expectations, {
    score: (b, e) => {
      const s = matchScore(b, e);
      if (s === null) return null;
      return inSeries.has(b.id) ? Math.max(s, 70) : s;
    },
  });

  return pairs.map((p) => ({
    templateId: template.id,
    projected: projected[p.expectation]!,
    posted: candidates[p.booking]!,
    postedWasLoose: !inSeries.has(candidates[p.booking]!.id),
    score: p.score,
  }));
}

/** Booked rows of a series that do not sit on one of its scheduled dates. */
export function offGridRows(template: AuditTemplate, rows: readonly AuditRow[]): AuditRow[] {
  const own = rows.filter((r) => r.recurringId === template.id && r.posted);
  if (!own.length) return [];
  const last = own.reduce((max, r) => (r.date > max ? r.date : max), template.schedule.startDate);
  const grid = new Set(computeOccurrences(template.schedule, template.schedule.startDate, last));
  return own.filter((r) => !grid.has(r.date));
}
