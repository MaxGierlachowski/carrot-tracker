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
was needed. The default server is `https://tracker.hosting.home.mxgi.io`; it can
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

Releases must be signed with a stable key so updates install over each other.
Create one once and keep it safe:

```bash
keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 upload.jks   # -> secret ANDROID_KEYSTORE_BASE64
```

and add the secrets `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEY_PASSWORD` (store
and key password are the same) in the repository settings. Without them CI
signs test builds with the public debug key and publishes no release.
