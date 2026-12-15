/**
 * Merges the duplicates scripts/recurring-audit.ts reports. Dry run unless
 * --apply is given.
 *
 *   npx tsx --env-file=.env scripts/recurring-cleanup.ts <trackerId>           # dry run
 *   npx tsx --env-file=.env scripts/recurring-cleanup.ts <trackerId> --apply
 *
 * For each pair: the generated row (never one with a bank id: it is by
 * definition unbooked) is deleted, and the booking is attached to the series,
 * taking the series' category unless the user picked one by hand. Idempotent:
 * a second run finds nothing left to merge. Not run automatically.
 */
import { connect, parseArgs, printScan, scanTracker } from "./recurring-shared";

const args = parseArgs(
  process.argv.slice(2),
  "Usage: tsx --env-file=.env scripts/recurring-cleanup.ts <trackerId> [--apply]",
);
const pb = await connect();
const scan = await scanTracker(pb, args.trackerId);
printScan(scan);

if (!args.apply) {
  console.log(
    `\nDry run: nothing changed. Re-run with --apply to merge ${scan.duplicates.length} pair(s).`,
  );
  process.exit(0);
}

let merged = 0;
for (const d of scan.duplicates) {
  // Re-read both: the data may have moved since the scan.
  const projected = await pb
    .collection("transactions")
    .getOne(d.projected.id)
    .catch(() => null);
  const posted = await pb
    .collection("transactions")
    .getOne(d.posted.id)
    .catch(() => null);
  if (!projected || !posted) continue;
  if (projected.external_id || projected.reconciled) {
    console.error(`  skipped ${projected.id}: it is booked, not generated`);
    continue;
  }

  // Delete first: the booking may move onto the generated row's date, and the
  // (series, date) index allows one row per date.
  await pb.collection("transactions").delete(projected.id);
  const keepManual = scan.categorySource.get(posted.id) === "manual";
  await pb.collection("transactions").update(posted.id, {
    recurring: d.templateId,
    ...(keepManual ? {} : { category: d.projected.category, category_source: "manual" }),
  });
  merged++;
}
console.log(`\nMerged ${merged} pair(s).`);
