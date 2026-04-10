---
description: Security and implementation best practices for dashboard authentication with Logto: token storage & refresh, OIDC flows (PKCE/state/nonce), server-side JWT validation, secure cookie settings, CORS/redirect constraints, XSS/CSRF mitigations, and logging/error handling
alwaysApply: false
---

# Auth Security Standards

Purpose: concise, production-ready security rules for implementing dashboard authentication with Logto. Use these as a checklist and coding guidance for frontend, backend, and integration work.

Notes:
- Keep tokens short-lived. Avoid persistent client-side storage of sensitive tokens.
- Prefer server-mediated refresh flows and/or HttpOnly cookies for refresh tokens.
- Enforce OIDC best practices (PKCE, state, nonce) and strict JWT validation on APIs.

## 1. Token storage and refresh strategy (MANDATORY)

Guidance:
- NEVER store access tokens (or refresh tokens) in localStorage or sessionStorage. These are accessible to injected scripts and vulnerable to XSS.
- Use short-lived access tokens (e.g., 5–15 minutes). Use refresh tokens with rotation and server-side checks.
- Preferred approaches (ranked):
  1. Server-side refresh endpoint + refresh token stored in Secure, HttpOnly cookie. Access tokens may be returned in-memory to the SPA or set as a short-lived HttpOnly cookie for same-site usage.
  2. If refresh token must be in the browser, store only in HttpOnly, Secure cookie (with appropriate SameSite) and use a server refresh proxy to exchange it for access tokens.
  3. If you must keep an access token client-side temporarily, keep it in memory (React state) and never persist it.

BAD (do not do):
```javascript
// BAD - storing a long-lived access token in localStorage
localStorage.setItem('access_token', token);
```

GOOD (preferred pattern):
- Backend defines POST /api/auth/refresh which reads refresh cookie and issues a new short-lived access token (returned in JSON or set as HttpOnly cookie). See @auth/server-refresh-endpoint.ts

Example: server sets refresh cookie (illustrative header only — do not embed secrets):

Set-Cookie: refresh_token=<opaque-token>; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000

Client fetch to refresh (browser):
```javascript
// CLIENT - do not write tokens to localStorage
const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
// server returns minimal session info or sets cookies; keep access token in memory only
```

Notes on rotation and revocation:
- Implement refresh token rotation: issue a new refresh token on refresh and revoke the previous one.
- Maintain a server-side revocation list / store to invalidate tokens on logout or compromise.

References: @auth/client-session.tsx, @auth/server-refresh-endpoint.ts

## 2. OIDC best practices (MANDATORY)

- Use Authorization Code flow with PKCE (code_challenge_method=S256). Do NOT use implicit flows for SPAs.
- Always include and validate state and nonce values to prevent CSRF and replay attacks.
- Request minimal scopes needed (e.g., openid profile email + API scopes as required).
- Use response_type=code and response_mode=query (or fragment if your platform requires, but code is standard).

Authorization URL example (construct dynamically; do not hardcode secrets):
```
https://{logto-issuer}/oauth2/authorize?
  response_type=code&
  client_id={CLIENT_ID}&
  redirect_uri=https://dashboard.example.com/auth/callback&
  scope=openid%20profile%20email%20offline_access&
  state={RANDOM_STATE}&
  code_challenge={CODE_CHALLENGE}&
  code_challenge_method=S256
```

Server-side/Callback checks:
- Verify returned state matches stored state for this session.
- Validate ID token nonce matches the value sent during the request.
- Exchange code + PKCE verifier at the token endpoint.

Reference: @auth/oidc-config.md

## 3. Server-side JWT validation (MANDATORY)

Every backend/API that accepts access tokens MUST validate tokens properly.
Required checks (all of these):
- Signature verification (use issuer's JWKS; support RS256 verification).
- aud (audience) matches your API/audience value(s).
- iss (issuer) matches the identity provider's issuer URL.
- exp (expiration) has not passed; optionally check nbf and iat.
- token use/type if present (e.g., access vs id token).
- scopes/claims contain required permissions for the endpoint.

DO NOT trust client-side token validation alone; always validate on the server.

Example pseudo-code checks (use a vetted library like jose, jwks-rsa, or framework SDKs). See @auth/jwt-validation.ts

```javascript
// PSEUDO - validate decoded JWT payload
if (payload.iss !== expectedIssuer) throw new Error('invalid issuer');
if (!payload.aud || !payload.aud.includes(expectedAudience)) throw new Error('invalid audience');
if (Date.now() / 1000 >= payload.exp) throw new Error('token expired');
// Verify signature using JWKS (not shown)
```

Key handling:
- Cache JWKS keys with proper TTL and refresh logic; handle key rotation.
- Fail closed on verification errors.

Logging:
- Log the reason for validation failure (e.g., 'expired', 'invalid signature') but NEVER log the raw token value.

## 4. Secure cookie settings (MANDATORY for cookie-based flows)

When using cookies for refresh tokens or session cookies:
- HttpOnly — prevents JavaScript access
- Secure — only sent over HTTPS
- SameSite — choose Strict or Lax when possible. Use None only if cross-site requests are required (must also set Secure).
- Path and Domain — scope cookies narrowly (Path=/api/auth or similar)
- Use reasonable Max-Age/Expires; prefer rotation over very long lifetimes

Example Set-Cookie header (recommended):

Set-Cookie: refresh_token=<opaque>; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=1209600; SameSite=Strict

Notes about SameSite:
- If your SPA and auth provider are on different sites and you must use cross-site cookies for refresh, set SameSite=None; Secure and ensure CORS and explicit redirect URIs are configured safely.

## 5. CORS and redirect URI constraints (MANDATORY)

CORS:
- Restrict Access-Control-Allow-Origin to exact origins (no wildcard) for environments that serve sensitive endpoints.
- Use credentials: true only for endpoints that need cookies. In the browser fetch use credentials:'include' for cookie flows.

Redirect URIs:
- Only register exact redirect URIs with Logto (no wildcards). Segregate environments: dev/staging/prod each have their own registered URIs.
- Validate the redirect URI server-side where applicable and do not allow arbitrary redirect targets.

Example CORS header for server responses (illustrative):

Access-Control-Allow-Origin: https://dashboard.example.com
Access-Control-Allow-Credentials: true

## 6. XSS and CSRF mitigations (MANDATORY)

XSS:
- Use framework-provided escaping and avoid dangerouslySetInnerHTML in React without strict sanitization.
- Implement a strong Content-Security-Policy (CSP) to reduce the risk of token theft via injected scripts.
- Keep application dependencies up to date to reduce third-party XSS vectors.

CSRF (if using cookie-based auth):
- Rely on SameSite cookies where possible.
- Implement a CSRF token (double-submit cookie or per-session token) for state-changing endpoints.

Double-submit cookie pattern (example):
1. Server sets HttpOnly refresh cookie and also sets a separate non-HttpOnly cookie csrf_token with a random value.
2. Client reads csrf_token cookie and sends header X-CSRF-Token with that value on unsafe requests.
3. Server verifies header value matches cookie value.

Example request header the client sends:

X-CSRF-Token: <value-from-cookie>

Note: Keep the refresh_token HttpOnly; csrf_token is readable by JavaScript only to allow header submission.

## 7. Logout and token revocation

- Support revoking refresh tokens server-side on logout and rotate refresh tokens on use.
- Invalidate server-side session state and clear cookies with Set-Cookie (expired) on logout.

Example cookie clear:

Set-Cookie: refresh_token=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0

## 8. Logging and error handling (MANDATORY)

What to log (structured logs):
- Auth events: sign-in attempts (success/failure), refresh failures, token validation errors, logout events.
- Include: timestamp, user id (if known), client_id, correlation/request id, reason code (e.g., expired, invalid_signature).

What NOT to log:
- Raw tokens (access_token, refresh_token, id_token).
- Full PII (e.g., SSN); redact sensitive fields.

Error messages to clients:
- Return minimal, actionable errors. Do not expose internal validation logic or stack traces.
- Use standardized error codes (e.g., 401 Unauthorized, 403 Forbidden) and an internal correlation id for diagnostics.

Example structured log entry (illustrative):

{ "ts": "2026-01-01T12:00:00Z", "event": "token_validation_failed", "user": null, "client_id": "dashboard-client", "reason": "expired", "request_id": "abc-123" }

## 9. Testing & audit checklist (use during PRs and security reviews)

- Token Storage: verify no tokens persist in localStorage/sessionStorage or in URLs after auth redirect.
- Cookie Flags: verify HttpOnly, Secure, and SameSite values for auth cookies.
- PKCE/state/nonce: verify these are generated, stored, and validated at callback.
- JWT validation: simulate expired signature, wrong issuer, wrong audience; ensure API rejects.
- CSRF: ensure state-changing endpoints reject requests without valid CSRF token or SameSite protections.
- XSS: run basic DOM-injection tests and verify CSP and escaping prevent token leakage.
- Rotation/Revocation: ensure refresh token rotation works and old tokens are rejected.

Acceptance checklist for this story:
- Protected dashboard routes require authentication and return to requested page after login.
- Access tokens are not stored in localStorage/sessionStorage; refresh handled via HttpOnly cookie / server endpoint.
- Server validates issuer/audience/exp/signature for all incoming tokens.
- Redirect URIs are exact and registered per environment.

## 10. Quick references to canonical project files

- Server refresh & revocation endpoint: @auth/server-refresh-endpoint.ts
- Client session handling (in-memory & cookie usage): @auth/client-session.tsx
- OIDC configuration and PKCE helpers: @auth/oidc-config.md
- JWT validation utilities: @auth/jwt-validation.ts

## 11. Short examples summary

BAD pattern (insecure):
```javascript
// BAD: storing access token persistently on the browser
localStorage.setItem('access_token', token);
```

GOOD pattern (recommended):
- Keep access token in memory only; store refresh token in HttpOnly cookie; refresh via POST /api/auth/refresh (credentials: 'include').
- Validate tokens server-side and rotate refresh tokens.

---

If you need focused guidance (e.g., example Express middleware for JWT validation or a sample refresh endpoint), ask for a rule focused on that single concern so we can keep rules concise and composable.
