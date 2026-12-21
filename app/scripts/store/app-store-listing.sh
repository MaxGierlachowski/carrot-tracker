#!/usr/bin/env bash
# Uploads the App Store listing of the version in app.json: texts and URLs from
# fastlane/metadata/ios, screenshots from fastlane/screenshots/ios, the age
# rating from fastlane/rating.json and the review contact. Creates the version in
# "Prepare for Submission" if there is none. It never attaches a build and never
# submits for review.
#
# Needs fastlane and the App Store Connect API key:
#   ASC_KEY_ID, ASC_ISSUER_ID and either ASC_KEY_P8 (the key itself) or ASC_KEY_PATH.
# Run from app/: scripts/store/app-store-listing.sh
set -euo pipefail
cd "$(dirname "$0")/../.."

: "${ASC_KEY_ID:?}" "${ASC_ISSUER_ID:?}"
key_json=$(mktemp)
trap 'rm -f "$key_json"' EXIT
node -e '
  const fs = require("fs");
  let key = process.env.ASC_KEY_P8 || fs.readFileSync(process.env.ASC_KEY_PATH, "utf8");
  // The secret may hold the .p8 file itself or its base64.
  if (!key.includes("BEGIN")) key = Buffer.from(key, "base64").toString("utf8");
  fs.writeFileSync(process.argv[1], JSON.stringify({
    key_id: process.env.ASC_KEY_ID, issuer_id: process.env.ASC_ISSUER_ID, key, in_house: false,
  }));
' "$key_json"

version=$(node -p 'require("./app.json").expo.version')
bundle_id=$(node -p 'require("./app.json").expo.ios.bundleIdentifier')

export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 FASTLANE_SKIP_UPDATE_CHECK=1 FASTLANE_HIDE_TIMESTAMP=1
fastlane deliver \
  --api_key_path "$key_json" \
  --app_identifier "$bundle_id" \
  --app_version "$version" \
  --platform ios \
  --metadata_path fastlane/metadata/ios \
  --screenshots_path fastlane/screenshots/ios \
  --app_rating_config_path fastlane/rating.json \
  --skip_binary_upload true \
  --skip_app_version_update false \
  --overwrite_screenshots true \
  --submit_for_review false \
  --automatic_release false \
  --run_precheck_before_submit false \
  --force true
