// Uploads the Google Play store listing from fastlane/metadata/android through the
// Play Developer API, in one edit: contact details and default language
// (details.json), title and descriptions per language (<lang>/*.txt), and the
// store icon, feature graphic and screenshots (<lang>/images). Languages without
// a folder are removed from the listing. It does not touch any track or release.
//
// Needs the service account key in PLAY_SERVICE_ACCOUNT_JSON (its JSON) or
// PLAY_SERVICE_ACCOUNT_FILE (a path). Run from app/:
//   node scripts/store/play-listing.mjs [--dry-run]
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const packageName = JSON.parse(fs.readFileSync("app.json", "utf8")).expo.android.package;
const root = "fastlane/metadata/android";
const isDryRun = process.argv.includes("--dry-run");
const imageTypes = ["icon", "featureGraphic"];
const screenshotTypes = ["phoneScreenshots", "sevenInchScreenshots", "tenInchScreenshots"];

const account = JSON.parse(
  process.env.PLAY_SERVICE_ACCOUNT_JSON ||
    fs.readFileSync(process.env.PLAY_SERVICE_ACCOUNT_FILE ?? "", "utf8"),
);

async function accessToken() {
  const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/androidpublisher",
    aud: account.token_uri,
    iat: now,
    exp: now + 3600,
  };
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64(claims)}`;
  const signature = crypto.sign("RSA-SHA256", Buffer.from(unsigned), account.private_key);
  const response = await fetch(account.token_uri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature.toString("base64url")}`,
    }),
  });
  const body = await response.json();
  if (!body.access_token) throw new Error(`Play sign-in failed: ${body.error ?? response.status}`);
  return body.access_token;
}

const token = await accessToken();
const api = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}`;
const upload = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${packageName}`;

async function call(method, url, body, contentType = "application/json") {
  const response = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": contentType },
    body: body === undefined || Buffer.isBuffer(body) ? body : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok)
    throw new Error(`${method} ${url.replace(api, "")}: ${response.status} ${text}`);
  return text ? JSON.parse(text) : {};
}

const read = (file) => fs.readFileSync(file, "utf8").trim();
const languages = fs
  .readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);
const details = JSON.parse(fs.readFileSync(path.join(root, "details.json"), "utf8"));

const edit = await call("POST", `${api}/edits`, {});
const at = `${api}/edits/${edit.id}`;
const uploadAt = `${upload}/edits/${edit.id}`;
console.log(`Edit ${edit.id} for ${packageName}`);

for (const language of languages) {
  const dir = path.join(root, language);
  const listing = {
    language,
    title: read(path.join(dir, "title.txt")),
    shortDescription: read(path.join(dir, "short_description.txt")),
    fullDescription: read(path.join(dir, "full_description.txt")),
  };
  if (listing.title.length > 30 || listing.shortDescription.length > 80) {
    throw new Error(`${language}: title over 30 or short description over 80 characters`);
  }
  if (listing.fullDescription.length > 4000) throw new Error(`${language}: description too long`);
  await call("PUT", `${at}/listings/${language}`, listing);
  console.log(`Listing ${language}`);

  for (const type of [...imageTypes, ...screenshotTypes]) {
    const images = path.join(dir, "images");
    const files = imageTypes.includes(type)
      ? fs.readdirSync(images).filter((name) => name.startsWith(`${type}.`))
      : fs.existsSync(path.join(images, type))
        ? fs
            .readdirSync(path.join(images, type))
            .filter((name) => /\.(png|jpe?g)$/i.test(name))
            .sort()
            .map((name) => path.join(type, name))
        : [];
    if (files.length === 0) continue;
    await call("DELETE", `${at}/listings/${language}/${type}`);
    for (const file of files) {
      const contentType = file.endsWith(".png") ? "image/png" : "image/jpeg";
      const bytes = fs.readFileSync(path.join(images, file));
      await call(
        "POST",
        `${uploadAt}/listings/${language}/${type}?uploadType=media`,
        bytes,
        contentType,
      );
    }
    console.log(`  ${type}: ${files.length}`);
  }
}

await call("PATCH", `${at}/details`, details);
console.log(`Details: default language ${details.defaultLanguage}`);

const { listings = [] } = await call("GET", `${at}/listings`);
for (const { language } of listings) {
  if (languages.includes(language)) continue;
  await call("DELETE", `${at}/listings/${language}`);
  console.log(`Removed listing ${language}`);
}

await call("POST", `${at}:validate`);
if (isDryRun) {
  await call("DELETE", at);
  console.log("Dry run: the edit is valid and was discarded");
} else {
  await call("POST", `${at}:commit`);
  console.log("Committed");
}
