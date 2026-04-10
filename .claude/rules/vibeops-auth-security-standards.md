---
description: Secure authentication rules for token handling, JWT validation, refresh lifecycle, redirect whitelists, CSRF/XSS mitigations, and safe logging
globs: "**/*.{ts,tsx,js,jsx}"
alwaysApply: false
---

# Auth Security Standards

Purpose: concise, actionable rules to guide secure implementation of dashboard authentication (e.g., Logto integration). These rules cover token storage choices, refresh lifecycle, server-side JWT validation, redirect URI whitelists, CSRF/XSS mitigations, token lifetimes and rotation, logout/revocation, and safe logging/error handling.

NOTE: Reference canonical implementations instead of copying large blocks of code. See @auth/server-utils.ts, @auth/client-hooks.ts, @auth/jwks-cache.ts, and @auth/logto-config.ts for examples.

## 1. Token Storage: choose according to threat model

Guideline: Prefer in-memory storage for short-lived access tokens in SPAs and use httpOnly, Secure cookies for refresh tokens when the backend can manage sessions. Never store sensitive long-lived tokens in localStorage.

- When to use in-memory (SPA):
  - Threat model prioritizes protection from XSS.
  - Access token is short-lived (e.g., <= 5 minutes) and re-requested/renewed frequently.
  - Use in-memory + refresh mechanism (refresh token in httpOnly cookie) or silent re-auth via secure channel.

- When to use httpOnly cookies (recommended for web apps with server-side APIs):
  - Store refresh tokens in httpOnly Secure cookies with SameSite settings.
  - Access tokens may be returned to the client in-memory or rotated via cookie-based session endpoints.

BAD (insecure): storing refresh tokens or long-lived access tokens in localStorage

```js
// BAD - vulnerable to XSS
localStorage.setItem('refresh_token', token);
```

GOOD (recommended): httpOnly cookie + in-memory access token

```js
// Server: set refresh cookie (pseudo)
res.cookie('refresh_token', refreshToken, {
  httpOnly: true,
  secure: true,            // true in production (HTTPS)
  sameSite: 'Strict',      // or 'Lax' depending on cross-site flow
  path: '/api/auth',       // restrict path
  maxAge: 30 * 24 * 60 * 60 * 1000 // refresh token lifetime example
});

// Client: keep access token in memory only
let accessToken = null; // not persisted to localStorage
```

## 2. Refresh token lifecycle & rotation

- Use refresh token rotation: issue a new refresh token when the old one is used. Invalidate the previous refresh token on the server.
- Track refresh token identifiers (token IDs) or use a database-backed session store to allow revocation.
- Enforce single-use refresh tokens: on reuse of an older refresh token, revoke all sessions for that account.
- Minimal refresh token lifetime should balance UX and security; prefer shorter lifetimes in high-risk environments and require re-authentication for long inactivity.

Example flow (high level):
1. Client sends httpOnly refresh cookie to /api/auth/refresh.
2. Server verifies refresh token, checks DB/session for token ID and rotation counter.
3. Server issues new access token + new refresh token, stores new token ID, invalidates old one.
4. Server sets new httpOnly refresh cookie and returns access token in response body (or sets short-lived access cookie).

BAD - stateless long-lived refresh tokens without rotation

```js
// BAD - cannot revoke or detect reuse
// Server accepts the same refresh token indefinitely until expiry
```

GOOD - rotate refresh tokens and persist token ID

```js
// GOOD - pseudo server logic
// verifyRefreshToken(refreshToken) -> { sub, tokenId }
// if tokenId != DB.tokenId -> possible reuse -> revoke
// else issue new refresh token with new tokenId and persist
```

Reference: @auth/server-utils.ts

## 3. Server-side JWT validation (MANDATORY)

Always validate JWTs on the backend. Never rely solely on client checks.

Validation checklist (all required):
- signature verification using trusted keys (JWKs/JWKS caching)
- issuer (iss) matches configured identity provider (Logto issuer)
- audience (aud or azp) includes the expected client id or API audience
- algorithm (alg) matches expected algorithm (e.g., RS256) and reject "none"
- token expiry (exp) and not-before (nbf) claims
- issued-at (iat) sanity checks
- token revocation / session existence (if refreshable or sessions are tracked)

Example (conceptual Node.js/Express snippet):

```js
// BAD - only checks decoded payload without signature check
const payload = jwt.decode(token);
if (payload.iss !== EXPECTED_ISS) throw new Error('invalid issuer');
```

```js
// GOOD - verify signature and claims (using a library like 'jose' or 'jsonwebtoken')
const key = await getJwksKey(kid); // cached from JWKS endpoint @auth/jwks-cache.ts
const payload = jwt.verify(token, key, {
  algorithms: ['RS256'],
  issuer: EXPECTED_ISS,
  audience: EXPECTED_AUD
});
```

Practical notes:
- Cache JWKS keys with sensible TTL and refresh on 5xx/404 from jwks endpoint.
- Respect key rotation: handle 'kid' lookup errors by refreshing JWKS cache once, then failing.
- Reject tokens with unexpected alg or missing kid.

Reference: @auth/jwks-cache.ts, @api/middleware/jwt-validate.ts

## 4. Redirect URI whitelisting (MANDATORY)

- Do not accept arbitrary redirect URIs from client query parameters.
- Maintain an allowlist of redirect URIs (exact match or strict origin + path policy) configured per client in server config.
- Validate incoming redirect_uri parameter against the allowlist and fail closed.

BAD:

```js
// BAD - open redirect: blindly redirects to client-provided URL
res.redirect(req.query.redirect_uri);
```

GOOD:

```js
const allowed = [
  'https://app.example.com/dashboard',
  'https://app.example.com/onboard'
];
if (!allowed.includes(req.query.redirect_uri)) {
  throw new Error('invalid_redirect_uri');
}
res.redirect(req.query.redirect_uri);
```

- For dynamic tenants, store allowed redirect URIs server-side per client id and never derive them solely from user input.
- Log attempts to use an invalid redirect_uri (do not log the full URL if it may contain tokens).

Reference: @auth/logto-config.ts

## 5. CSRF and XSS mitigations

CSRF
- If using cookies to authenticate (httpOnly cookies), protect state-changing endpoints with CSRF defenses.
  - Prefer SameSite=Strict or Lax where possible.
  - For SPA + cookie refresh flows, implement synchronized anti-CSRF tokens (double-submit cookie or server session-based token) for unsafe methods (POST/PUT/DELETE).

Double-submit cookie pattern (example):

```js
// Server sets an anti-csrf cookie (not httpOnly) and requires client to echo it in a custom header
res.cookie('csrf_token', csrfToken, { sameSite: 'Lax', secure: true });
// Client reads cookie and sends X-CSRF-Token header with modifying requests
```

XSS
- Never store long-lived secrets in localStorage or inject tokens into the DOM unsafely.
- Apply a strict Content Security Policy (CSP) and escape/encode all user-controlled outputs.
- Sanitize inputs where appropriate (but do not rely on sanitization as your only defense for tokens).

## 6. Token lifetimes, rotation policy, and least privilege

- Access tokens: short-lived (e.g., 1–15 minutes depending on sensitivity).
- Refresh tokens: longer but rotate on use, and allow server-side revocation.
- Minimize scopes and claims to what the client/API needs. Prefer audience-scoped tokens for APIs.
- If possible, use separate tokens for different audiences (API vs frontend) rather than broad multi-purpose tokens.

## 7. Logout & revocation

- Implement logout to clear client-side state and invalidate server-side refresh tokens/session.
- For single sign-out across IdP sessions, use the IdP's end session endpoint and verify redirect behavior.
- On suspicious activity or refresh misuse, invalidate tokens and optionally force re-authentication for the affected account.

## 8. Error handling & safe logging

Do:
- Log structured events with correlation/request id, user id (sub), outcome, and non-sensitive error codes.
- Mask or never log tokens, credential values, full redirect URIs that may carry tokens, or secrets.
- Log enough context to investigate (e.g., issuer mismatch, token expired, signature invalid) but not sensitive payloads.

BAD logging example:

```text
ERROR verifying token: token=eyJhbGci... userId=123
```

GOOD logging example:

```text
WARN auth.jwt.verify failed - reason=expired_token, sub=123, reqId=abc-456
```

- Return normalized error responses to clients (avoid surface-level debug details). For example, return 401 Unauthorized for invalid tokens with a short error code and log the detailed reason server-side.

## 9. Integration specifics (Logto / OIDC best practices)

- Use the OIDC Authorization Code flow with PKCE for SPAs and confidential clients for server apps.
- Validate 'state' parameter on return to prevent CSRF during auth flows.
- Validate 'nonce' in ID tokens for replay protection when applicable.
- Confirm the IdP (Logto) uses recommended signing algorithms (RS256) and configure your verifier accordingly.
- Ensure clients are registered with correct redirect URIs and that the server validates audience/issuer as described above.

Reference: @auth/logto-config.ts

## 10. Practical checklists for PRs / security audits

Before merging auth-related changes, verify:
- [ ] No tokens are written to localStorage or appended to URLs
- [ ] Refresh tokens are stored in httpOnly cookies or server sessions, not accessible to JS
- [ ] JWT verification checks issuer, audience, algorithm, signature, exp/nbf
- [ ] JWKS caching is implemented with TTL and refresh behavior
- [ ] Redirect URIs are validated against a server-side whitelist
- [ ] CSRF protections exist for cookie-based auth flows
- [ ] CSP and XSS mitigations are present for client code displaying user data
- [ ] Logs avoid printing tokens/credentials and include request correlation ids
- [ ] Refresh token rotation or revocation is implemented

## 11. References to canonical files (do not copy content)
- See @auth/server-utils.ts for refresh and cookie handling patterns.
- See @auth/jwks-cache.ts for JWKS retrieval and caching best practices.
- See @auth/client-hooks.ts for safe client-side token usage (in-memory only).
- See @auth/logto-config.ts for client id/redirect URI configuration examples.

---

If a change requires relaxing any of the above rules, document the threat model and risk acceptance in the PR description and include a remediation plan (e.g., timeline to introduce rotation or shorter lifetimes).
