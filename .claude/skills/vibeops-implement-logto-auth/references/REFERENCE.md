# Reference: Logto integration patterns and backend token validation

This reference collects concrete recommendations and verification steps to implement a secure Logto integration. Adapt SDK method names to your project's Logto SDK.

## Client-side patterns

1. Single client instance
   - Create one client instance (logtoClient) and reuse it across provider and helper functions.

2. Provider + hooks
   - Wrap the app with the Logto provider and use SDK hooks for current auth state and sign-in/out helpers.

3. Token retrieval
   - Always request tokens at call time (eg getAccessToken) rather than reading a stored token from persistent storage.

4. Token storage
   - Prefer in-memory storage managed by the SDK.
   - If a server-based flow is used (SSR), store and refresh tokens in secure, HttpOnly cookies set by your backend.

5. Redirect handling
   - Preserve `from` state when redirecting unauthenticated users. After a successful login, navigate back to that `from` path.

## Attaching tokens to outgoing requests

- For axios: use request interceptor to call SDK.getAccessToken() and set Authorization: Bearer <token>.
- For fetch: implement a wrapper function that injects the Authorization header.

## Token refresh strategies

- Use the SDK's native refresh or silent renewal.
- If implementing manual refresh, schedule refresh before token expiry and implement retry/backoff with limits.

## Backend validation (Node/Express example pattern)

This example describes the verification steps. Do not copy secrets or private key material into the repo.

1. Obtain the Logto issuer and JWKS URI from Logto tenant metadata.
2. Use a JWT library to validate tokens:
   - Verify signature using keys from JWKS.
   - Validate claims: `iss` (issuer), `aud` (audience/client id), `exp` (expiry), and optionally `nbf` and `iat`.

Example (conceptual) middleware flow:

```js
// Pseudocode / pattern only
const jwksClient = createJwksClient({ jwksUri: LOGTO_JWKS_URI });

async function validateAccessToken(token) {
  const decoded = decodeJwt(token); // do not trust decode alone
  const kid = decoded.header.kid;
  const pubKey = await jwksClient.getSigningKey(kid);
  const verified = verifyJwtSignature(token, pubKey);
  // validate claims
  if (verified.iss !== LOGTO_ISSUER) throw new Error('Invalid issuer');
  if (!verified.aud.includes(LOGTO_CLIENT_ID)) throw new Error('Invalid audience');
  if (Date.now() >= verified.exp * 1000) throw new Error('Token expired');
  return verified;
}
```

Security note: Use well-maintained libraries (e.g., jose, jwks-rsa with jsonwebtoken, or platform-native libraries) and keep them updated.

## Error handling patterns

- On token validation failure: return HTTP 401 and an explanatory error code for clients.
- On signature/parse errors: log the occurrence without storing the token or secret values.
- Implement rate-limiting on auth-related endpoints to prevent abuse.

## Whitelist redirects and state

- Maintain a server-side or static list of whitelisted return URLs / paths to prevent open-redirects.
- Use state parameters in OAuth flows to correlate requests/responses and protect against CSRF.

## Testing and CI

- Mock the Logto client in unit tests so tests do not depend on live Logto services.
- For integration tests, use a dedicated test tenant or local mock server.
- Include tests for:
  - Protected route redirect behavior (return-to preserved)
  - Token attachment to API requests
  - Refresh success and refresh failure handling

