# Support chat (Chatwoot)

Signed-in users write to support under **Support**, on the web and in the app.
The server proxies the client API of a self-hosted [Chatwoot](https://www.chatwoot.com/),
so neither browser nor app ever talks to it (`src/server/services/support.ts`).

- Every user is one Chatwoot contact, signed with the inbox's HMAC token. Its id
  is derived from that token, so nothing is stored in PocketBase.
- Chatwoot's webhook tells the server about an answer. The user gets one email
  until they open the chat, and none while it is open.
- Without the variables below the chat is hidden.

## Set up

One Chatwoot serves several projects: each gets its own account. Ours runs in
Dokploy at <https://support.hosting.home.mxgi.io>, with the account "Carrot Tracker".

1. Create an account and in it an **API** inbox with enforced user identity
   validation.
2. Set these on the app, from the inbox's settings under Configuration:

   ```
   CHATWOOT_URL=https://support.hosting.home.mxgi.io
   CHATWOOT_INBOX_IDENTIFIER=<inbox identifier>
   CHATWOOT_HMAC_TOKEN=<HMAC token>
   ```

3. Add an account webhook for the event `message_created` with the URL
   `<PUBLIC_SITE_URL>/api/support/webhook/<secret>`. The secret is
   `printf webhook | openssl dgst -sha256 -hmac "$CHATWOOT_HMAC_TOKEN"`.
