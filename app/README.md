# Carrot Tracker for Android (Expo)

The native app. It talks to the same `/api` routes as the web app and shares
its design and logic with it, so both can grow side by side.

## What is shared with the web app

| Shared            | Where                                                                                          | How the app uses it                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Colours, radius   | `src/lib/design/tokens.ts`                                                                     | `npm run tokens` (root) writes `src/styles/tokens.css` for the web and `app/src/theme.css` for Uniwind |
| Component tones   | `src/lib/design/variants.ts`                                                                   | Same class names for Amount, IconTile, chips                                                           |
| API client        | `src/lib/api-client.ts`                                                                        | `createApiClient` with the server address and session cookies                                          |
| Statement import  | `src/lib/statementImport.ts`                                                                   | Same review rows, column mapping and save as the web import                                            |
| Bank sync         | `src/lib/bankSync.ts`                                                                          | Same countries, consent warnings and sync summaries                                                    |
| Add form          | `src/lib/transactionDraft.ts`                                                                  | Same draft, validation and save as the web form                                                        |
| Formatting, lists | `src/lib/format.ts`, `transactionDisplay.ts`, `rowDisplay.ts`, `spendingBars.ts`, `filters.ts` | Same amounts, dates, day groups and bars                                                               |
| Types, schemas    | `src/shared/`                                                                                  | The API's shapes                                                                                       |

In app code `@/` is the shared web source and `~/` is the app's own code. Only
`@/lib` and `@/shared` may be imported (ESLint enforces it), so web code there
must stay free of the DOM, `window` and Node. The components themselves are
native ports of the web ones (`src/components/react/shared`), with the same
names, props and variants.

## Sign in

The app signs in with the web account. The server answers with the same two
httpOnly cookies it gives a browser; the app keeps them in secure storage and
sends them back (`src/lib/cookies.ts`, `src/lib/session.ts`). No server change
was needed. The default server is `https://carrot-tracker.hosting.home.mxgi.io`; it can
be changed on the sign in screen.

## Demo

"Try the demo" on the sign in screen opens the app with sample data and no account, for the
store reviewers. `carrottracker://demo` does the same. Everything stays on the device; "End demo"
under More leaves it. See "Demo mode" in [AGENTS.md](../AGENTS.md).

## Screens

The tabs are Overview, Transactions, Statistics and More. More holds every
other entry of the web sidebar and settings: Recurring, Trips, Import
statement, Bank sync, Tracker and members, Accounts, AI categorization, Connect
Claude, Admin and data. The owner-only ones are hidden from members, as on the
web.

### Connecting a bank

The bank's consent page opens in an in-app browser. The app starts the
connection with `client: "app"`, so the server marks its `state` with an `app-`
prefix; `/api/bank/callback` then sends the bank's answer on to
`carrottracker://bank-callback`, and the app finishes the connection through
`POST /api/bank/complete` with its own session (`src/lib/bankLink.ts`). The
check that the state belongs to the signed-in user stays on the server.

## Develop

```bash
cd app
npm install
npm start            # Metro; needs a development build (npx expo run:android)
npm run ci           # lint, typecheck (shared code included), Jest
```

Never edit `android/` or `ios/`: `expo prebuild` generates them.

## APK

`.github/workflows/android.yml` builds a release APK on every pull request and
push to main that touches `app/`, `src/lib/` or `src/shared/`, then installs it
on an Android emulator and checks it reaches the sign in screen
(`scripts/smoke.sh`; the job log holds the app's log and a screenshot).

Every merge to main then publishes a GitHub release with the next number
(`001`, `002`, ...) and the APK, once the signing secrets below are set. A
numeric tag or a manual run with a release number does the same. The number
is the Android versionCode, so each release installs over the previous one.

Releases are signed with the shared upload key, the same for all apps of the
account. It lives only in the repository secrets: `ANDROID_KEYSTORE_BASE64`
(a PKCS12 keystore, base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`
(`upload`) and `ANDROID_KEY_PASSWORD`. The config plugin of
[app-kit](https://github.com/MaxGierlachowski/app-kit) reads them at build time. Without them CI signs test builds with the public debug key and
publishes no release.

## Stores

Both store builds are started by hand (Actions, "Run workflow"). Raise
`expo.ios.buildNumber` and `expo.android.versionCode` in `app.json` first.

| Workflow                              | Does                                                                                                                           |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `.github/workflows/ios.yml`           | Builds the iOS app and uploads it to TestFlight; optionally uploads the App Store listing                                      |
| `.github/workflows/store-android.yml` | Builds the app bundle, checks its upload certificate, uploads it to Play internal testing; optionally uploads the Play listing |

Secrets: `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` (App Store Connect API
key), `IOS_DIST_P12` and `IOS_DIST_PASSWORD` (Apple Distribution certificate),
`APPLE_TEAM_ID` (also as a variable), `PLAY_SERVICE_ACCOUNT_JSON` and the
Android keys above. Nothing is ever submitted for review or released to
production by these workflows.

After an upload to TestFlight, `ios.yml` also announces the build to the app's update
prompt. How the app finds and offers updates: [docs/app-updates.md](../docs/app-updates.md).

The store listings live in `fastlane/`, in German (`de-DE`) and English (`en-US`):

- `metadata/ios/<locale>/*.txt`: name, subtitle, description, keywords,
  promotional text, release notes and URLs; `metadata/ios/*.txt` and
  `review_information/` hold the copyright, category and review contact.
  `rating.json` answers the age rating questionnaire.
- `screenshots/ios/<locale>/`: App Store screenshots (iPhone 6.9", iPad 13").
- `metadata/android/<locale>/`: Play title, short and full description, and
  `images/` (512 px icon, feature graphic, screenshots); `details.json` holds the
  contact details and default language. `assets/feature-graphic.html` is the
  source of the feature graphic.
- `whatsnew/whatsnew-<locale>`: release notes of a Play upload.

`scripts/store/app-store-listing.sh` (fastlane deliver) and
`scripts/store/play-listing.mjs` upload them; the workflows run them with the
`listing` input. The demo login for the review is entered in App Store Connect
and Play Console only, never in the repository.
