# Update prompts in the mobile app

When a newer version exists for the way this copy was installed, the app offers it. The logic is shared
with our other apps in [app-kit](https://github.com/MaxGierlachowski/app-kit). Here are only its settings
(`app/src/lib/updates.ts`), the moment and the dialogs (`app/src/components/AppUpdates.tsx`).

| Installed from | How a newer version is found                                                  | What happens                                                                       |
| -------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Google Play    | Google's In-App Updates API, for every track                                  | Google's own dialog (flexible flow), then a banner with the download and "Install" |
| App Store      | `itunes.apple.com/lookup` for the device's country, then the Austrian store   | "Update available", opens the App Store page                                       |
| TestFlight     | `https://carrot-tracker.hosting.home.mxgi.io/app/updates.json`                | "Update available", opens the app in TestFlight                                    |
| Anything else  | Not checked: APKs from GitHub, development and ad hoc builds, emulators, demo | Nothing                                                                            |

- **Where a copy came from**: on Android the package that installed it (`com.android.vending`). On iOS
  a store build has no provisioning profile, and the name of its receipt tells the App Store from
  TestFlight.
- **When**: on start and on return to the app, at most every 15 minutes, only when signed in. The
  dialog waits until a tab is open without a sheet, the keyboard or the usage data question.
- **Banner**: after a yes to Google's dialog, `app/src/components/UpdateBanner.tsx` shows the download
  above the tab bar and then "Install". It stays until the update is installed, also after a restart
  of the app. TestFlight and the App Store load updates themselves and report nothing to the app, so
  there is no banner on iOS.
- **"Later"**: a version is offered once a day at most, whatever the answer was. A newer one may be
  offered at once. The device keeps this under `carrot-update-asked`.
- **Errors**: offline or on any error the app stays silent. If Google's dialog fails to open, our own
  one offers the Play Store page.

## The TestFlight file

Apple has no public API for the newest TestFlight build, so the workflow announces it:

1. `ios.yml` uploads the build. Its job `announce` (action `update-feed` of app-kit) then asks App Store
   Connect every minute until testers can install it.
2. It writes `updates.json` as the only file of the branch `app-updates`. No workflow listens to that branch, and a push with the workflow's own token starts none anyway.
3. The web server reads the file from GitHub every five minutes at most
   (`src/server/services/updateFeed.ts`) and answers it at `/app/updates.json`, `{}` while there is
   none. The app talks to our server only.

If `announce` fails, the build is still in TestFlight, only without a prompt: use "Re-run failed jobs".

App Review also runs in the sandbox and cannot be told from TestFlight. While a version is in review,
upload no newer build, or the reviewer may see the prompt.

## Testing it

`cd app && npm test` covers the moment and the dialogs, the tests of app-kit the version comparison, the
source and "Later". The rest needs real installs, and two builds that both contain this feature:

- **Google Play**: install build N from the internal testing track, upload N+1, wait until the Play
  Store shows it, then open the app. The Play Store caches: opening the app's page there refreshes it.
- **TestFlight**: install build N, run the TestFlight workflow for N+1, wait for `announce`, check the
  file above, then open the app.
- **App Store**: only once a version is published and a second one follows.
- To be asked again within a day, reinstall the app on Android; iOS keeps the answer in the keychain
  across a reinstall, so wait a day or use the next build.
