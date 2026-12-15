/**
 * Shared by scripts/recurring-audit.ts and scripts/recurring-cleanup.ts: reads
 * one tracker's series and transactions as a superuser and finds the
 * duplicates `findDuplicates` describes. Reads only.
 */
import PocketBase from "pocketbase";

import {
  type AuditRow,
  type AuditTemplate,
  type DuplicatePair,
  findDuplicates,
  offGridRows,
} from "../src/lib/recurring/duplicates";
import type { Frequency, WeekendRoll } from "../src/lib/recurring/schedule";

export interface Args {
  trackerId: string;
  json: boolean;
  apply: boolean;
}

export function parseArgs(argv: string[], usage: string): Args {
  const trackerId = argv.find((a) => /^[a-z0-9]{15}$/.test(a));
  if (!trackerId) {
    console.error(usage);
    process.exit(1);
  }
  return { trackerId, json: argv.includes("--json"), apply: argv.includes("--apply") };
}

export async function connect(): Promise<PocketBase> {
  const url = process.env.POCKETBASE_URL;
  const email = process.env.POCKETBASE_ADMIN_EMAIL;
  const password = process.env.POCKETBASE_ADMIN_PASSWORD;
  if (!url || !email || !password) {
    console.error(
      "POCKETBASE_URL, POCKETBASE_ADMIN_EMAIL and POCKETBASE_ADMIN_PASSWORD are required.",
    );
    process.exit(1);
  }
  const pb = new PocketBase(url);
  pb.autoCancellation(false);
  await pb.collection("_superusers").authWithPassword(email, password);
  return pb;
}

interface TemplateRecord {
  id: string;
  type: "expense" | "income";
  description: string;
  amount: number;
  frequency: Frequency;
  start_date: string;
  end_date: string;
  excluded_dates: unknown;
  interval?: number;
  anchor_day?: number;
  weekend_roll?: WeekendRoll | "";
  tolerance_days?: number;
  amount_tolerance?: number;
}

interface TransactionRecord {
  id: string;
  type: "expense" | "income";
  description: string;
  amount: number;
  category: string;
  category_source: string;
  transaction_date: string;
  reconciled: boolean;
  recurring: string;
  external_id?: string;
}

export interface TrackerScan {
  templates: AuditTemplate[];
  rows: AuditRow[];
  /** Raw category source per row, so the cleanup keeps manual choices. */
  categorySource: Map<string, string>;
  duplicates: DuplicatePair[];
  offGrid: Array<{ templateId: string; row: AuditRow }>;
}

export async function scanTracker(pb: PocketBase, trackerId: string): Promise<TrackerScan> {
  const filter = pb.filter("tracker = {:tracker}", { tracker: trackerId });
  const templateRecords = await pb
    .collection("recurring_templates")
    .getFullList<TemplateRecord>({ filter, batch: 500 });
  const txRecords = await pb
    .collection("transactions")
    .getFullList<TransactionRecord>({ filter, sort: "transaction_date", batch: 500 });

  const templates: AuditTemplate[] = templateRecords.map((t) => ({
    id: t.id,
    type: t.type,
    description: t.description,
    amount: t.amount,
    toleranceDays: t.tolerance_days || null,
    amountTolerance: t.amount_tolerance || null,
    schedule: {
      frequency: t.frequency,
      interval: t.interval || 1,
      startDate: t.start_date,
      endDate: t.end_date || null,
      excludedDates: Array.isArray(t.excluded_dates) ? (t.excluded_dates as string[]) : [],
      anchorDay: t.anchor_day || null,
      weekendRoll: t.weekend_roll || "none",
    },
  }));
  const rows: AuditRow[] = txRecords.map((r) => ({
    id: r.id,
    date: r.transaction_date,
    amount: r.amount,
    type: r.type,
    description: r.description,
    category: r.category,
    recurringId: r.recurring || null,
    posted: Boolean(r.external_id) || Boolean(r.reconciled),
  }));

  // A loose booking is offered to every series; the best-scoring one keeps it.
  const candidates = templates
    .flatMap((t) => findDuplicates(t, rows))
    .sort((a, b) => b.score - a.score);
  const used = new Set<string>();
  const duplicates: DuplicatePair[] = [];
  for (const pair of candidates) {
    if (used.has(pair.posted.id) || used.has(pair.projected.id)) continue;
    used.add(pair.posted.id);
    used.add(pair.projected.id);
    duplicates.push(pair);
  }

  return {
    templates,
    rows,
    categorySource: new Map(txRecords.map((r) => [r.id, r.category_source])),
    duplicates,
    offGrid: templates.flatMap((t) =>
      offGridRows(t, rows).map((row) => ({ templateId: t.id, row })),
    ),
  };
}

const fmt = (r: AuditRow) =>
  `${r.date}  ${r.amount.toFixed(2).padStart(9)}  ${r.description}  [${r.id}]`;

export function printScan(scan: TrackerScan): void {
  const name = new Map(scan.templates.map((t) => [t.id, t.description]));
  console.log(`${scan.templates.length} series, ${scan.rows.length} transactions\n`);

  console.log(
    `Suspected duplicates (generated row + booking of the same payment): ${scan.duplicates.length}`,
  );
  for (const d of scan.duplicates) {
    console.log(`  series "${name.get(d.templateId)}" (score ${d.score})`);
    console.log(`    remove generated  ${fmt(d.projected)}`);
    console.log(
      `    keep booking      ${fmt(d.posted)}${d.postedWasLoose ? "  (attach to series)" : ""}`,
    );
  }
  const total = scan.duplicates.reduce((s, d) => s + d.projected.amount, 0);
  console.log(`  counted twice in totals so far: ${total.toFixed(2)}\n`);

  console.log(`Booked rows off their series' schedule: ${scan.offGrid.length}`);
  for (const o of scan.offGrid) console.log(`  "${name.get(o.templateId)}"  ${fmt(o.row)}`);
}
