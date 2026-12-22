# Bank sync (PSD2 via Enable Banking)

Carrot Tracker reads booked transactions straight from your bank through
[Enable Banking](https://enablebanking.com), a licensed PSD2 account-information
provider. You log in at your bank once, approve read access, and bookings then
arrive about four times a day.

## Why Enable Banking

GoCardless Bank Account Data (formerly Nordigen) was the well-known free option,
but it no longer takes new sign-ups. Enable Banking offers the same thing for
personal use: a **restricted production application** that can only read
accounts you link to it yourself, free of charge, with no contract. It covers
N26 and Erste Bank / Sparkassen among thousands of European banks.

## One-time setup

1. Sign up at <https://enablebanking.com/cp/applications> and register a new
   application:
   - **Environment:** Production
   - **Redirect URLs:** `https://carrot-tracker.hosting.home.mxgi.io/api/bank/callback` (and
     `http://localhost:4321/api/bank/callback` for local development)
   - Let the control panel generate the key; it downloads `<application id>.pem`.
2. On the application, click **Activate by linking accounts** and link one of
   your own accounts. This switches it to restricted mode, which is all a
   personal deployment needs.
3. Set the environment (Dokploy → the app → Environment):

   ```
   ENABLE_BANKING_APP_ID=<the application id, a UUID>
   ENABLE_BANKING_PRIVATE_KEY=<base64 of the .pem>
   ```

   `base64 -i <id>.pem | tr -d '\n'` gives a one-line value. The raw PEM with
   literal `\n` escapes works too.

4. Redeploy. The schema sync adds the `bank_connections` and `bank_accounts`
   collections and the `transactions.external_id` field.

## Connecting a bank

Settings → **Integrations** → **Connect a bank** (tracker owners only). Pick the
country and bank, log in at the bank, approve. Back in Carrot Tracker every
account the bank shared is listed; **each N26 Space is its own account**. For
each one choose:

- **Import into:** an existing tracker account, a new one, or "Don't import".
  An account whose IBAN matches one already in the tracker is linked
  automatically.
- **Import from:** bookings before this date are ignored. Set it to the day
  after your last CSV import to avoid overlap; empty means the last 30 days.

Saving runs the first sync for that account immediately.

You can connect several logins (two N26 accounts, N26 and Erste, ...). Each is a
separate connection with its own consent.

## What a sync does

For every linked account, `src/server/services/banking/sync.ts`:

1. Reads booked transactions since the last booking minus seven days (banks
   book late) and drops those already imported, keyed by the bank's own id
   (`transactions.external_id`, unique per account).
2. Brings recurring series up to date for that window and runs the same matcher
   as the CSV import. A booking that matches an existing transaction -- a
   subscription occurrence, a CSV row, an expense you or Claude entered by hand
   -- **reconciles** it: the row gets the real amount, the account and the bank
   id, and stays part of its series. It is not added a second time.
3. Adds everything else as new transactions, with a merchant and a category
   chosen from how you filed that merchant before, then AI categorization (if
   enabled), the merchant's default and keyword rules.

Transfers between two synced accounts (N26 main account → Space) arrive as an
expense and an income on different accounts and are paired by the existing
transfer detection, so they do not count as spending.

Pending bookings are skipped until they are booked; bookings in a currency
other than EUR are skipped and reported on the account.

## Scheduling

The app server syncs due connections itself: a check every 15 minutes, syncing
any connection whose last sync is older than `BANK_SYNC_INTERVAL_MINUTES`
(default 360, i.e. four times a day, which is what banks allow for unattended
access under PSD2). Due-ness comes from the database, so restarts do not cause
extra reads. Set it to `0` to turn the built-in scheduler off.

To drive it from outside instead (Dokploy schedule, cron, Windmill), set
`BANK_SYNC_SECRET` and call:

```
curl -X POST -H "Authorization: Bearer $BANK_SYNC_SECRET" \
  -H "Content-Type: application/json" https://<domain>/api/bank/sync-all
```

The `Content-Type` header is required: Astro's origin check answers 403 to a
body-less POST without one.

Users can also press **Sync now**, and Claude can call `sync_bank_accounts`.

## Consent expiry

A consent lasts up to 180 days (less at some banks). The connection shows the
date and a warning in the last two weeks. When it lapses the status turns
**expired**; press **Reconnect**, log in again, and the account mappings carry
over by IBAN.

## Security

- The browser never talks to Enable Banking or the bank. Every API call is
  made server-side with a JWT signed by the application's private key.
- The session id and the bank's account ids are `hidden` fields, written only
  by the server through the superuser client; members can see that a
  connection exists and when it synced, nothing more.
- Syncs run as the user who gave consent (an impersonated PocketBase client),
  so collection rules still apply to every transaction they write. If that
  user leaves the tracker, the connection stops with an error.
- Carrot Tracker never sees banking passwords: login and approval happen on
  the bank's own pages.
