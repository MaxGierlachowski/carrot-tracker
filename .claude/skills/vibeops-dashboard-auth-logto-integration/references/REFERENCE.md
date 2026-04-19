# Reference: Logto Integration Details

This reference lists the configuration keys, security checks, and recommended libraries when integrating Logto into a dashboard.

## Environment variables (recommended names)

- LOGTO_ISSUER: The Logto tenant base URL (e.g., https://tenant.logto.app).
- LOGTO_CLIENT_ID: Client ID for your dashboard application.
- LOGTO_REDIRECT_URI: Redirect URI configured in Logto (e.g., https://app.example.com/api/auth/callback).
- LOGTO_LOGOUT_URI: Post-logout redirect URI.
- LOGTO_AUDIENCE: (Optional) API audience to request for access tokens.
- NODE_ENV: environment (development|production) — use secure cookies and HTTPS in production.

Do not hardcode secrets in source code. Use environment-specific config management and secret stores.

## Recommended client libraries

- Frontend (React): @logto/react or official Logto React adapter
- Backend (Node): jose (for JWT validation), jwks-rsa (optional), jsonwebtoken (less recommended than jose for JWKS handling)

## Token validation checklist (server)

1. Verify signature (use JWKS from issuer: /.well-known/jwks.json).
2. Verify issuer (iss claim matches LOGTO_ISSUER).
3. Verify audience (aud claim includes your API audience or client id, per configuration).
4. Verify expiration (exp) and not-before (nbf) claims.
5. Optionally verify subject (sub) and email claim if you need user identity.
6. Check required scopes/permissions on the access token for the endpoint.
7. Cache JWKS keys for a short duration; refresh on key rotation.

## Session storage strategies

- SDK-managed in-memory or HTTP-only cookies (preferred for server-side rendering and improved security).
- Avoid localStorage for access tokens in production if the app handles sensitive data.

## Return-to / post-auth redirect handling

- Preserve the original requested path in the login redirect (use state parameter or a query param like returnTo).
- After successful sign-in, read the state or query, validate it (prevent open redirect attacks), then redirect back.

Validation tips for returnTo:
- Only allow relative paths within your site (e.g., begin with "/")
- Reject external URLs or paths containing protocol or hostname

## Error handling

- Surface user-friendly messages on auth failures (invalid token, expired session, insufficient scopes).
- Log auth errors server-side with request context (no tokens in logs).

## Security considerations

- Use HTTPS everywhere in production.
- Use short-lived access tokens and validate on each request.
- Use refresh tokens only if necessary and store them securely (HTTP-only cookies with sameSite=strict when appropriate).
- Implement rate limiting on authentication endpoints to mitigate abuse.

## Libraries and patterns (quick mapping)

- jose (npm): modern, recommended for JWT + JWKS validation.
  Example: createLocalJWKSet + jwtVerify.
- jwks-rsa: helper to fetch and cache JWKS; can be used with jsonwebtoken.

## Further reading

- Logto docs: follow Logto's official documentation for platform-specific adapters and updated examples.
- JWT best practices: verify keys, rotate, and enforce audience/issuer checks.

