---
name: implement-logto-auth
description: Integrates Logto authentication into a web dashboard using Logto React components. Provides step-by-step guidance for client and redirect URI configuration, protecting frontend routes, secure session and token storage & refresh strategies, logout behavior, and wiring tokens into backend API calls. Use when integrating Logto into a dashboard, protecting routes, or implementing secure token handling and logout flows. Trigger terms: Logto, logto, dashboard, authentication, protected routes, tokens, refresh, logout.
license: Apache-2.0
compatibility: Works with React 18+ and Node.js 18+. Adapt token verification snippets to your runtime.
metadata:
  author: engineering-team
  version: "1.0"
argument-hint: "[route]"
---

# Implement Logto Auth

## Quick Start
- Configure an application (client) in the Logto admin with exact redirect and logout URIs for each environment (dev/staging/prod).
- Add a Logto React provider to the app root and use Logto React hooks/components to sign in and sign out.
- Protect dashboard routes with a reusable ProtectedRoute wrapper that redirects unauthenticated users to Logto and preserves the requested path.
- Store access tokens in memory and handle refresh via a backend refresh endpoint that uses an httpOnly, Secure refresh cookie. Avoid storing access tokens in localStorage.
- Verify tokens on the backend using JWT verification (issuer, audience, signature, exp) and enforce scopes/claims.

## When to use
Use this skill when adding or standardizing Logto-based authentication to a dashboard application (SPA or SSR). Trigger this workflow when the repo or task mentions Logto, dashboard authentication, protected routes, tokens, refresh, or logout behavior.

## Workflow / Instructions
Follow these steps in order. Each step includes concrete code or configuration patterns suitable for production usage.

### 1) Logto tenant & client configuration (admin console)
- Create a client for each environment (dev/staging/prod). Use separate clients to avoid cross-environment tokens.
- Allowed Redirect URIs: Add exact redirect URIs the app will use, e.g. `https://app.example.com/auth/callback` and `http://localhost:3000/auth/callback` for local dev.
- Logout/Sign-out URIs: Add exact post-logout redirect URIs, e.g. `https://app.example.com/`.
- Grant types: enable Authorization Code with PKCE (do NOT use implicit flow for modern apps).
- Scopes: request minimal scopes required by your backend APIs (e.g., `openid profile email api:read`).

Security checks:
- Validate redirect URIs exactly (no wildcards) in the Logto console.
- Do not embed client secrets in frontend code. Use secrets only on backend services.

### 2) Frontend integration (React)
Use Logto React components / provider at the application root.

Example (app root):

```jsx
// src/main.jsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import { LogtoProvider } from '@logto/react'; // adjust if your SDK package differs
import App from './App';

createRoot(document.getElementById('root')).render(
  <LogtoProvider
    clientId={process.env.REACT_APP_LOGTO_CLIENT_ID}
    endpoint={process.env.REACT_APP_LOGTO_ENDPOINT} // issuer URL or Logto endpoint
    redirectUri={`${window.location.origin}/auth/callback`}
    // opt: responseMode, responseType are handled by SDK; ensure PKCE is used
  >
    <App />
  </LogtoProvider>
);
```

Protected route wrapper (SPA using React Router v6):

```jsx
// src/components/ProtectedRoute.jsx
import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useLogto } from '@logto/react';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, signIn } = useLogto();
  const location = useLocation();

  if (isAuthenticated) return children;

  // Redirect to Logto login, preserving intended path in `state` so we can return after auth
  // The SDK's signIn method should accept `redirectUri` or use the provider's redirect
  signIn({ redirectUri: `${window.location.origin}/auth/callback`, state: JSON.stringify({ returnTo: location.pathname }) });

  // While redirect is pending, show a small fallback
  return <div>Redirecting to sign in...</div>;
}
```

Callback handling: read the state and return to the requested page.

```jsx
// src/pages/AuthCallback.jsx
import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLogto } from '@logto/react';

export default function AuthCallback() {
  const { handleSignInRedirectCallback } = useLogto();
  const navigate = useNavigate();

  useEffect(() => {
    (async () => {
      const result = await handleSignInRedirectCallback(); // SDK resolves tokens and session
      // Example: state contains returnTo path
      const state = result?.state && JSON.parse(result.state || '{}');
      navigate(state?.returnTo || '/dashboard', { replace: true });
    })();
  }, [handleSignInRedirectCallback, navigate]);

  return <div>Signing in...</div>;
}
```

Notes:
- Prefer SDK-managed sign-in flows so cookies (if any) and session handling stay consistent.
- Preserve the original requested path in state to satisfy acceptance criteria AC2 (Return to requested page after login).

### 3) Token storage & refresh strategy (recommended, production-safe)
Goals: minimize exposure of tokens in the browser, allow secure refresh, and avoid XSS/CSRF pitfalls.

Pattern (recommended):
- Access token: keep in memory (app state). Short TTL (e.g., 5–15 minutes) is recommended.
- Refresh token: store in an httpOnly, Secure, SameSite=strict cookie set by your backend after a successful auth code exchange. The cookie is not readable by JavaScript.
- Refresh flow: when access token expires, the frontend calls a backend refresh endpoint (POST /api/auth/refresh) which reads the httpOnly refresh cookie, requests a new access token from Logto, and returns the new access token to the frontend. The backend re-sets the refresh cookie when necessary.

Why this is secure:
- httpOnly cookie prevents XSS from reading refresh token.
- Refresh endpoint must be CSRF-protected (use SameSite=strict + double-submit CSRF token or require a custom header on the fetch so browsers won't send it cross-site by default).

Example fetch wrapper that requests refresh transparently:

```js
// src/utils/fetchWithAuth.js
import { getAccessToken } from './authState'; // SDK or app-managed memory getter

export async function fetchWithAuth(url, options = {}) {
  let token = getAccessToken();
  let res = await fetch(url, attachToken(options, token));

  if (res.status === 401) {
    // Try to refresh via backend endpoint which uses httpOnly refresh cookie
    const refreshRes = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
    if (!refreshRes.ok) throw new Error('Session expired');

    const { accessToken } = await refreshRes.json();
    // update memory state
    setAccessToken(accessToken);
    // retry original request
    res = await fetch(url, attachToken(options, accessToken));
  }

  return res;
}

function attachToken(options, token) {
  return {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
    },
    credentials: 'include', // keep cookies for same-site calls if needed
  };
}
```

Edge cases:
- For single-page apps that cannot use httpOnly cookies, consider using an authorization code + PKCE flow with silent reauthorization via an invisible iframe or the SDK's silent refresh (only if your provider supports secure silent renew). Prefer server-backed refresh when possible.

### 4) Backend token verification & API protection
Backend responsibilities:
- Validate all incoming access tokens on protected endpoints: verify signature (via JWKS), issuer, audience, expiration, and required scopes/claims.
- Reject tokens that do not include expected claims (sub, scope, exp) or that fail signature checks.

Concrete example (Node + Express using `jose` and JWKS):

```js
// server/middleware/verifyJwt.js
import { jwtVerify } from 'jose';
import fetch from 'node-fetch';

let jwks; // cache JWKS in memory with TTL

async function getJWKS(jwksUri) {
  if (jwks && jwks.expires > Date.now()) return jwks.keys;
  const res = await fetch(jwksUri);
  const body = await res.json();
  jwks = { keys: body.keys, expires: Date.now() + 60 * 60 * 1000 }; // 1 hour cache
  return jwks.keys;
}

export function requireAuth({ issuer, audience, jwksUri, requiredScopes = [] }) {
  return async function (req, res, next) {
    try {
      const auth = req.headers.authorization;
      if (!auth || !auth.startsWith('Bearer ')) return res.status(401).end();
      const token = auth.slice('Bearer '.length);

      const keys = await getJWKS(jwksUri);
      // jose library supports a KeyStore; convert keys as appropriate for your runtime
      const { payload } = await jwtVerify(token, /* derived key for kid from keys */, {
        issuer,
        audience,
      });

      // scope check example
      const tokenScopes = (payload.scope || '').split(' ');
      for (const s of requiredScopes) {
        if (!tokenScopes.includes(s)) return res.status(403).end();
      }

      req.user = { sub: payload.sub, email: payload.email, claims: payload };
      next();
    } catch (err) {
      console.error('JWT verification failed', err);
      return res.status(401).end();
    }
  };
}
```

Notes:
- Use a trusted JWT library (jose, jsonwebtoken + jwks-rsa) and cache JWKS.
- Validate issuer, audience, exp, nbf, and signature.
- Enforce minimal scopes for each route.

### 5) Refresh endpoint (backend)
- Implement a secure /api/auth/refresh endpoint that:
  1. Reads the httpOnly refresh token cookie.
  2. Exchanges it with Logto's token endpoint for a new access token (and optionally a renewed refresh token).
  3. Sets a (rotated) refresh token in an httpOnly Secure SameSite cookie.
  4. Returns the new access token in the JSON body to update the frontend's memory-only store.

Security notes for the refresh endpoint:
- Require a custom header (e.g., `X-Requested-With: XMLHttpRequest`) or check Origin/Referer to mitigate CSRF.
- Set cookie flags: httpOnly; Secure; SameSite=Strict (or Lax depending on needs); Path=/; use `Secure` in production.
- Rotate refresh tokens on each refresh (invalidate the prior refresh token server-side if Logto supports it).

### 6) Logout
Frontend behavior:
- Clear in-memory tokens and user state.
- Call backend endpoint to clear refresh cookie (set cookie expiry to past/empty value) and optionally call Logto's end_session endpoint to terminate the provider session.
- Redirect user to a post-logout page.

Example frontend logout handler (calls backend to clear cookie and optionally provider logout URL):

```js
async function logout() {
  // 1) Clear client state
  clearAccessToken();

  // 2) Ask backend to clear refresh cookie
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });

  // 3) Optionally redirect to Logto's end_session endpoint to fully sign out of the provider
  const logoutUrl = `${process.env.REACT_APP_LOGTO_END_SESSION_ENDPOINT}?post_logout_redirect_uri=${encodeURIComponent(window.location.origin)}`;
  window.location.href = logoutUrl;
}
```

Backend logout endpoint must clear the httpOnly refresh cookie.

### 7) Error handling & UX
- Show clear messages for expiration, insufficient scopes, and network problems.
- For 401 from API: attempt one refresh then redirect to login if refresh fails.
- Avoid leaking auth internals in UI errors (log them server-side but present user-friendly messages client-side).

## Security Audit Checklist (must pass before shipping)
- [ ] Redirect URIs are exact and configured per environment (no wildcard URIs).
- [ ] Authorization Code + PKCE is used; implicit flow disabled.
- [ ] No client secrets are embedded in frontend bundles.
- [ ] Access tokens are not persisted to localStorage or other long-lived browser storage.
- [ ] Refresh tokens are stored only in httpOnly Secure cookies and rotated on use.
- [ ] Refresh endpoint enforces CSRF protections (SameSite, custom header, or double-submit token).
- [ ] Backend validates JWT signature, issuer, audience, expiry, and scopes.
- [ ] JWKS are cached with a reasonable TTL and refreshed on key rotation.
- [ ] Logout clears both frontend state and server-side refresh cookie; optional provider session termination is supported.
- [ ] Use HTTPS everywhere in production and set appropriate HSTS headers.
- [ ] Content Security Policy (CSP) and X-Frame-Options are configured to reduce XSS/CSRF risk.
- [ ] Session timeouts and token lifetimes are reviewed by security team.

## Examples
- See [examples/sample.md](examples/sample.md) for an end-to-end scenario that demonstrates protecting a dashboard route, performing sign-in, returning to the requested page, doing an API call, and logging out.

## Additional resources
- See [references/REFERENCE.md](references/REFERENCE.md) for environment variables, cookie settings, and more code snippets.

