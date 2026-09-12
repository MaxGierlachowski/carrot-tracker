/**
 * Deletes every transaction and recurring template in a tracker.
 *
 * A development convenience for resetting a tracker without dropping the
 * account, its members or its categories. Requires superuser credentials.
 *
 *   node scripts/pb-clear-data.mjs <trackerId>
 */
import PocketBase from "pocketbase";

const trackerId = process.argv[2];
if (!trackerId) {
  console.error("Usage: node scripts/pb-clear-data.mjs <trackerId>");
  process.exit(1);
}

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

const tracker = await pb.collections.getOne("trackers").then(
  () => pb.collection("trackers").getOne(trackerId),
  () => null,
);
if (!tracker) {
  console.error(`No tracker with id ${trackerId}`);
  process.exit(1);
}

async function deleteAll(collection, filter) {
  const rows = await pb.collection(collection).getFullList({ filter, fields: "id", batch: 500 });
  for (let i = 0; i < rows.length; i += 200) {
    const batch = pb.createBatch();
    for (const row of rows.slice(i, i + 200)) batch.collection(collection).delete(row.id);
    await batch.send();
  }
  return rows.length;
}

// Templates cascade to the occurrences they generated, so they go first.
const templates = await deleteAll("recurring_templates", `tracker = "${trackerId}"`);
const transactions = await deleteAll("transactions", `tracker = "${trackerId}"`);

console.log(
  `Cleared tracker ${trackerId}: ${transactions} transactions, ${templates} recurring templates.`,
);
