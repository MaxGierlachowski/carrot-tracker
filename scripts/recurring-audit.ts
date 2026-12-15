/**
 * Read-only diagnosis of one tracker's recurring series. Writes nothing.
 *
 *   npx tsx --env-file=.env scripts/recurring-audit.ts <trackerId> [--json]
 *
 * Lists generated rows that sit next to the real booking of the same payment
 * (double counted), booked rows off their series' schedule, and what
 * scripts/recurring-cleanup.ts --apply would merge.
 */
import { connect, parseArgs, printScan, scanTracker } from "./recurring-shared";

const args = parseArgs(
  process.argv.slice(2),
  "Usage: tsx --env-file=.env scripts/recurring-audit.ts <trackerId> [--json]",
);
const pb = await connect();
const scan = await scanTracker(pb, args.trackerId);

if (args.json) {
  console.log(
    JSON.stringify(
      {
        trackerId: args.trackerId,
        duplicates: scan.duplicates,
        offGrid: scan.offGrid,
      },
      null,
      2,
    ),
  );
} else {
  printScan(scan);
}
