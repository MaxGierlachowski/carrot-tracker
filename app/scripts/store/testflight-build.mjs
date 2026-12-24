// Waits until App Store Connect has processed the build named in app.json and
// testers can install it, then prints {"version","build"} for the app's update
// check (docs/app-updates.md). Only reads from App Store Connect.
//
// Needs ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_P8 (the .p8 file or its base64).
//   node app/scripts/store/testflight-build.mjs > testflight.json
import crypto from "node:crypto";
import fs from "node:fs";

const APP_ID = "6850352895";
const POLL_MS = 60_000;
const GIVE_UP_MS = 90 * 60_000;

const { expo } = JSON.parse(fs.readFileSync(new URL("../../app.json", import.meta.url), "utf8"));
const version = expo.version;
const build = expo.ios.buildNumber;

const secret = process.env.ASC_KEY_P8 ?? "";
const key = secret.includes("BEGIN") ? secret : Buffer.from(secret, "base64").toString("utf8");

/** Apple accepts tokens for 20 minutes at most, so every request gets its own. */
function token() {
  const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "ES256", kid: process.env.ASC_KEY_ID, typ: "JWT" };
  const claims = {
    iss: process.env.ASC_ISSUER_ID,
    iat: now,
    exp: now + 600,
    aud: "appstoreconnect-v1",
  };
  const unsigned = `${b64(header)}.${b64(claims)}`;
  const signature = crypto.sign("sha256", Buffer.from(unsigned), {
    key,
    dsaEncoding: "ieee-p1363",
  });
  return `${unsigned}.${signature.toString("base64url")}`;
}

async function findBuild() {
  const query = new URLSearchParams({
    "filter[app]": APP_ID,
    "filter[version]": build,
    "filter[preReleaseVersion.version]": version,
    include: "buildBetaDetail",
    "fields[builds]": "version,processingState,buildBetaDetail",
    "fields[buildBetaDetails]": "internalBuildState",
    limit: "1",
  });
  const response = await fetch(`https://api.appstoreconnect.apple.com/v1/builds?${query}`, {
    headers: { authorization: `Bearer ${token()}` },
  });
  if (response.status === 429 || response.status >= 500) return {};
  if (!response.ok) {
    throw new Error(`App Store Connect answered ${response.status}: ${await response.text()}`);
  }
  const { data, included } = await response.json();
  return {
    processing: data[0]?.attributes.processingState,
    testing: included?.[0]?.attributes.internalBuildState,
  };
}

const deadline = Date.now() + GIVE_UP_MS;
for (;;) {
  const { processing, testing } = await findBuild().catch((error) => {
    // A dropped connection is worth another try, an answer of Apple's is not.
    if (error instanceof TypeError) return {};
    throw error;
  });
  console.error(`${version} (${build}): ${processing ?? "not listed yet"}, ${testing ?? "-"}`);
  if (processing === "FAILED" || processing === "INVALID") {
    throw new Error("Apple rejected the build while processing it");
  }
  if (processing === "VALID" && ["READY_FOR_BETA_TESTING", "IN_BETA_TESTING"].includes(testing)) {
    break;
  }
  if (Date.now() > deadline) throw new Error("Apple has not finished processing the build");
  await new Promise((resolve) => setTimeout(resolve, POLL_MS));
}
console.log(JSON.stringify({ version, build }));
