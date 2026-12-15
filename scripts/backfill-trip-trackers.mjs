/**
 * Assigns trips that have no tracker to their creator's tracker, when that is
 * unambiguous (the creator belongs to exactly one tracker). Trips created
 * before trips were tracker-scoped may lack one; until assigned they stay
 * visible to their creator only.
 *
 *   node --env-file-if-exists=.env scripts/backfill-trip-trackers.mjs          # dry run
 *   node --env-file-if-exists=.env scripts/backfill-trip-trackers.mjs --apply  # write
 *
 * Dry run by default and never run automatically: it only fills an empty
 * field, and prints every decision either way.
 */
import PocketBase from "pocketbase";

const apply = process.argv.includes("--apply");
const pb = new PocketBase(process.env.POCKETBASE_URL ?? "http://127.0.0.1:8090");
pb.autoCancellation(false);
await pb
  .collection("_superusers")
  .authWithPassword(process.env.POCKETBASE_ADMIN_EMAIL, process.env.POCKETBASE_ADMIN_PASSWORD);

const orphans = await pb.collection("trips").getFullList({ filter: 'tracker = ""' });
console.log(`${orphans.length} trip(s) without a tracker${apply ? "" : " (dry run)"}`);

let assigned = 0;
let ambiguous = 0;
for (const trip of orphans) {
  const memberships = await pb.collection("tracker_memberships").getFullList({
    filter: pb.filter("user = {:user}", { user: trip.user }),
    fields: "tracker",
  });
  const trackers = [...new Set(memberships.map((m) => m.tracker))];
  if (trackers.length !== 1) {
    ambiguous++;
    console.log(`  skip  ${trip.id} "${trip.title}": creator is in ${trackers.length} trackers`);
    continue;
  }
  console.log(`  ${apply ? "set " : "would"} ${trip.id} "${trip.title}" -> tracker ${trackers[0]}`);
  if (apply) await pb.collection("trips").update(trip.id, { tracker: trackers[0] });
  assigned++;
}

console.log(
  `\n${assigned} ${apply ? "assigned" : "assignable"}, ${ambiguous} left for manual review`,
);
