# Implement Logto Auth — Reference

This reference documents environment variables, cookie settings, recommended timeouts, and concrete patterns you should adopt when implementing the workflow in SKILL.md.

## Environment variables (example names)
- REACT_APP_LOGTO_CLIENT_ID: client id for the frontend Logto app (never a secret)
- REACT_APP_LOGTO_ENDPOINT: Logto issuer/endpoint (e.g., https://{tenant}.logto.io)
- SERVER_LOGTO_CLIENT_ID: client id used for backend token refresh/exchange
- SERVER_LOGTO_CLIENT_SECRET: backend client secret (ONLY on server-side env)
- SERVER_LOGTO_TOKEN_ENDPOINT: Logto token endpoint (for server-to-provider calls)
- SERVER_LOGTO_JWKS_URI: JWKS URI for signature verification
- SESSION_COOKIE_NAME: name of the httpOnly refresh token cookie (e.g., refresh_token)

NOTE: Do NOT store client secrets in repo. Use secure secret storage (Vault, cloud secret manager).

## Cookie settings (recommended)
- Name: refresh_token
- HttpOnly: true
- Secure: true (only over HTTPS)
- SameSite: Strict (or Lax if cross-site flows require it)
- Path: /
- Expires: set based on refresh token lifetime from provider; prefer rotation instead of long expiry

Example Set-Cookie header (backend):

Set-Cookie: refresh_token=<token>; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=604800

## Token lifetimes and rotation
- Access token TTL: short (5–15 minutes) in production to limit exposure.
- Refresh token TTL: longer (days to weeks) but rotate on each refresh and store server-side where possible.
- Rotation: when issuing a new refresh token, invalidate the previous refresh token server-side if provider supports it.

## Backend exchange & refresh flow (sequence)
1. Frontend receives authorization code on redirect callback and posts the code to backend (or backend performs the exchange during callback). Backend exchanges code for tokens using client secret.
2. Backend sets an httpOnly refresh cookie and returns a minimal access token to frontend (or relies on SDK-managed access token flows).
3. On access token expiry, frontend calls POST /api/auth/refresh (credentials: include). Backend reads refresh_token cookie and exchanges it for a new access token at Logto's token endpoint.
4. Backend sets a new refresh cookie (rotated) and returns a new access token to frontend.

## Example Express endpoints (high-level)

- POST /api/auth/exchange
  - Purpose: exchange authorization code for tokens (server-side)
  - Inputs: authorization code, redirect_uri
  - Actions: call Logto token endpoint with client secret, store refresh token in httpOnly cookie, return access token in body

- POST /api/auth/refresh
  - Purpose: get a fresh access token using httpOnly refresh cookie
  - Inputs: none (cookie sent automatically)
  - Actions: call token endpoint with grant_type=refresh_token, set rotated refresh cookie, return new access token

- POST /api/auth/logout
  - Purpose: clear refresh cookie and optionally notify provider
  - Actions: clear cookie (set expired) and return 200

## JWT verification checklist
- Verify signature using JWKS (kid -> key)
- Verify issuer === configured issuer
- Verify audience includes your API's audience/client ID
- Verify exp and nbf
- Verify required scopes are present in `scope` claim or an equivalent claim

## Example scope mapping policy
- UI routes requiring read-only dashboard: scope `dashboard:read`
- Admin routes requiring elevated rights: scope `dashboard:admin`
- Map scopes to internal roles when necessary, but check them on each request

## Suggested libraries
- Frontend: official Logto React SDK (use the provider and hooks it provides)
- Backend Node: `jose` for JWT verification, or `jsonwebtoken` + `jwks-rsa` for JWKS management

## Logging & monitoring
- Log authentication failures with contextual non-sensitive data (timestamp, endpoint, error type)
- Monitor token exchange rates and refresh rates to detect suspicious behavior
- Alert on repeated invalid tokens or signature verification failures

## Testing checklist
- Unit tests for ProtectedRoute guard to ensure redirect and return logic work
- Integration tests for auth callback flow (simulate code exchange and state restore)
- End-to-end test that verifies refresh endpoint rotates tokens and that logout clears cookies

