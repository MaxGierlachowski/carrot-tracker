# Product analytics (OpenPanel)

The iPhone and Android apps send usage data to the shared OpenPanel that all apps use, but only
after the user agrees: dashboard <https://analytics.hosting.home.mxgi.io>, API
<https://analytics.hosting.home.mxgi.io/api>. OpenPanel runs directly in Dokploy and is not part of
this repository. Carrot Tracker has its own project "Carrot Tracker" there with one write client:

| Client | Id                                     | Used by                                                                     |
| ------ | -------------------------------------- | --------------------------------------------------------------------------- |
| App    | `c414c67c-4605-4cc0-9946-67139782bb74` | `app/src/lib/analytics.ts`, with the client secret; it may only send events |

The web app and the server send nothing.

## How it works

- **App** (`app/src/lib/analytics.ts`): `track(name, props)` queues an event and sends it to
  OpenPanel's `POST /track`. Opt-in: the question comes on the first start, over the sign in screen
  (`app/src/components/AnalyticsConsent.tsx`); "Share usage data" under More changes the answer.
  Before a yes nothing leaves the phone, a no (or closing the question) drops what was queued. The
  answer and a random id live in secure storage (`carrot-analytics`); the id exists only while the
  user agrees and is never the account id. Unsent events are kept in memory only.
- **Demo:** the demo promises that nothing leaves the device, so `track()` does nothing while it
  runs. `demo_started` is sent just before it starts.
- **Never send** money or anything typed: no amounts, balances, budgets, categories, descriptions,
  merchants, banks, IBANs, account or trip names, server addresses, e-mail addresses, names,
  account ids, ids in paths or free text. A new kind of data needs an update of the privacy policy
  (`src/components/legal/PrivacyEn.astro` and `PrivacyDe.astro`) and of the store answers below.
- Users who say no are missing from all numbers; exact downloads are in App Store Connect and the
  Play Console.

## Setup

Only builds with both `EXPO_PUBLIC_ANALYTICS_URL` and `EXPO_PUBLIC_ANALYTICS_SECRET` track.
The release workflows (`ios.yml`, `store-android.yml`, `android.yml` for the GitHub APK) take the
repository variable `ANALYTICS_URL` (default `https://analytics.hosting.home.mxgi.io/api`) and the
repository secret `ANALYTICS_CLIENT_SECRET` (the App client's secret; OpenPanel's way for React
Native, the client may only write events). Development, tests, web, forks and self-built apps do
not track. The smoke test in `android.yml` answers "No, thanks", so CI sends nothing.

## Events

| Event                       | Properties                                | When                                                    |
| --------------------------- | ----------------------------------------- | ------------------------------------------------------- |
| `app_installed`             |                                           | First start: no answer yet and signed out               |
| `app_opened`                | `signed_in`                               | Start, or back after 5 minutes                          |
| `screen_view`               | `__path` (route pattern, `/budgets/[id]`) | Every screen                                            |
| `signed_up`                 |                                           | Account created (the confirmation e-mail is on its way) |
| `signed_in`                 |                                           | Signed in                                               |
| `demo_started`              |                                           | "Try the demo"                                          |
| `transaction_added`         | `source` (manual)                         | Saved in Add transaction                                |
| `statement_imported`        |                                           | CSV statement imported                                  |
| `bank_connection_started`   |                                           | A bank picked; the consent page opens                   |
| `bank_connection_completed` |                                           | The bank connection works                               |
| `bank_connection_failed`    | `reason` (cancelled, invalid, error)      | Closed, refused at the bank or failed                   |
| `bank_synced`               |                                           | "Sync now" on Bank sync                                 |
| `budget_created`            |                                           | New budget saved                                        |
| `recurring_created`         | `source` (new, transaction)               | New series, or a transaction made recurring             |

Every event also has `release`, `country` (device setting), operating system, its version, brand and
device model, and `__ip: 127.0.0.1`, so OpenPanel does not look up a location.

## Store privacy answers

The analytics answers, for the store consoles. Enter them when the app's privacy details are next
edited; the other data types follow from the privacy policy and are listed for completeness.

### App Store Connect: App Privacy

Tracking: **No** (nothing is combined with other companies' data or used for advertising; no App
Tracking Transparency prompt).

Data collected for analytics, only after the user agrees in the app, **not linked to the user's
identity**, **not used for tracking**:

- Usage Data → **Product Interaction**: purpose Analytics.
- Identifiers → **Device ID** (the random analytics id): purpose Analytics.

Other data, from the privacy policy, linked to the user, used only for App Functionality, not used
for tracking:

- Contact Info → Email Address, Name (the account's display name).
- Financial Info → Other Financial Info (transactions, accounts, recurring payments, budgets, and
  bank data when a bank is connected).
- User Content → Customer Support (support chat, when the user writes).
- Identifiers → User ID (the account id, sent with support chat messages).

### Google Play: Data safety

Encrypted in transit: **yes**. Users can request deletion: **yes** (Settings → Your account, and
<https://carrot-tracker.hosting.home.mxgi.io/delete-account>). For analytics:

- App activity → **App interactions**: collected, **not shared**, **optional** (users can choose:
  only after the consent question, can be withdrawn under More), purpose **Analytics**, not
  processed ephemerally.
- Device or other IDs → **Device or other IDs** (the random analytics id): collected, **not
  shared**, **optional**, purpose **Analytics**.

Other data, from the privacy policy, collected, not shared, purpose App functionality and Account
management:

- Personal info → Email address, Name.
- Financial info → Other financial info.
- Messages → Other in-app messages (support chat, optional).
