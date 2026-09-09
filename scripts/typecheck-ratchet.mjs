/**
 * `astro check` currently reports type errors that predate this tooling setup
 * (mostly stale generated Supabase types and number/string id mismatches).
 * Failing CI on all of them would leave the build permanently red, so this
 * script ratchets instead: the error count may fall, never rise.
 *
 * When you fix errors, lower BASELINE to the new count -- the script says so.
 * The PocketBase migration should drive this to 0, after which `ci` can call
 * `astro check` directly and this file can be deleted.
 */
import { spawnSync } from "node:child_process";

const BASELINE = 58;

const result = spawnSync("npx", ["astro", "check"], { encoding: "utf8", shell: false });
const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
// Strip ANSI colour codes before parsing the summary line.
const plain = output.replace(/\[[0-9;]*m/g, "");
const match = plain.match(/-\s*(\d+)\s+errors?/);

if (!match) {
  console.error(output);
  console.error("\ntypecheck-ratchet: could not parse the `astro check` summary.");
  process.exit(1);
}

const count = Number(match[1]);

if (count > BASELINE) {
  console.error(output);
  console.error(
    `\ntypecheck-ratchet: FAIL - ${count} type errors, baseline is ${BASELINE}.\n` +
      `You introduced ${count - BASELINE}. Fix them, or justify raising the baseline.`,
  );
  process.exit(1);
}

if (count < BASELINE) {
  console.log(
    `typecheck-ratchet: ${count} type errors (baseline ${BASELINE}).\n` +
      `You fixed ${BASELINE - count}. Lower BASELINE in scripts/typecheck-ratchet.mjs ` +
      `to ${count} to lock it in.`,
  );
  process.exit(0);
}

console.log(`typecheck-ratchet: ${count} type errors, unchanged from the baseline.`);
