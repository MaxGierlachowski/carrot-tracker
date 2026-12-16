# Carrot Tracker for Android (Expo)

The native app. It talks to the same `/api` routes as the web app and shares
its design and logic with it, so both can grow side by side.

## What is shared with the web app

| Shared            | Where                                                                                          | How the app uses it                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Colours, radius   | `src/lib/design/tokens.ts`                                                                     | `npm run tokens` (root) writes `src/styles/tokens.css` for the web and `app/src/theme.css` for Uniwind |
| Component tones   | `src/lib/design/variants.ts`                                                                   | Same class names for Amount, IconTile, chips                                                           |
| API client        | `src/lib/api-client.ts`                                                                        | `createApiClient` with the server address and session cookies                                          |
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
push to main that touches `app/`, `src/lib/` or `src/shared/`, and attaches it
to the run as an artifact. Pushing a numeric tag (`001`, `002`, ...) publishes
a GitHub release with the APK.

Releases must be signed with a stable key so updates install over each other.
Create one once and keep it safe:

```bash
keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 upload.jks   # -> secret ANDROID_KEYSTORE_BASE64
```

and add the secrets `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEY_PASSWORD` (store
and key password are the same) in the repository settings. Without them CI
signs test builds with the public debug key.
