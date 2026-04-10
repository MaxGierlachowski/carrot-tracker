---
name: implement-logto-auth
description: Integrate Logto authentication into a React dashboard: install and configure the Logto client, wrap the app with the provider, add login/signup/logout flows, protect routes and redirect back to the requested page, attach access tokens to API calls, implement session refresh and failure handling, and add automated tests. Use when adding or auditing dashboard authentication, protecting SPA routes, or implementing token-based API access.
license: Apache-2.0
compatibility: Requires React 18+, Node 16+ for build/test environment; compatible with React Router v6 and common HTTP clients (fetch/axios).
metadata:
  author: your-org
  version: "1.0"
argument-hint: "[route]"
allowed-tools: Read Grep Glob
---

# Implement Logto Auth

## Quick Start

1. Install the official Logto React SDK and client packages for your project (use the official package names from Logto). Example (adapt to your package manager):

   - npm: npm install @logto/client @logto/react
   - yarn: yarn add @logto/client @logto/react

2. Create and export a configured Logto client instance (client configuration should come from environment variables or a secrets manager -- never commit secrets).

3. Wrap your top-level app with the Logto provider so child components can access auth state.

4. Add a small auth layer:
   - A ProtectedRoute component (or HOC) that redirects unauthenticated users to the login page and preserves the intended destination.
   - Login, Sign-up and Logout actions using provider-supplied helpers.

5. Attach the access token to API requests (prefer request-time retrieval via SDK or in-memory cache; avoid long-lived localStorage tokens).

6. Implement session refresh handling (silent refresh or SDK refresh APIs), and clear local session state on failures.

7. Write unit and integration tests for happy and failure paths (protected route redirect, token attach, refresh failures).

## Workflow / Instructions

This section provides a recommended step-by-step workflow with concrete code patterns. Adapt lightweight names to the Logto SDK methods in your project.

### 1) Configuration and environment

- Create environment variables for values that differ per environment (dev/staging/prod):
  - LOGTO_ENDPOINT or LOGTO_ISSUER
  - LOGTO_CLIENT_ID
  - LOGTO_REDIRECT_URI (allowed redirect URI in Logto app settings)
  - LOGTO_LOGOUT_REDIRECT_URI

- Keep these values out of source control. In CI/CD, inject them from a secure secret store.

Security note: Do not store refresh tokens or long-lived tokens in localStorage. Prefer SDK-managed in-memory sessions or use secure, HttpOnly cookies if your architecture supports it.

### 2) Create and export a Logto client (example pattern)

- File: src/auth/logtoClient.ts

```ts
// Pattern: create a single client instance used by the provider and helpers
import { createLogtoClient } from "@logto/client"; // adapt to actual import

export const logtoClient = createLogtoClient({
  clientId: process.env.LOGTO_CLIENT_ID,
  endpoint: process.env.LOGTO_ENDPOINT,
  redirectUri: process.env.LOGTO_REDIRECT_URI,
  // enable PKCE by default if supported by the SDK
});
```

- Source of truth: configure via env variables in build/deploy pipeline.

### 3) Wrap the app with the provider

- File: src/main.tsx or src/index.tsx

```tsx
import React from "react";
import { createRoot } from "react-dom/client";
import { LogtoProvider } from "@logto/react"; // adapt to actual import
import { logtoClient } from "./auth/logtoClient";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <LogtoProvider client={logtoClient}>
      <App />
    </LogtoProvider>
  </React.StrictMode>
);
```

- Rationale: Provider ensures a single session store and hooks can access auth state.

### 4) Protect routes and preserve return-to behavior

Use React Router v6 pattern. Always preserve the original requested route so users return to it after login.

- File: src/components/ProtectedRoute.tsx

```tsx
import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useLogto } from "@logto/react"; // adapt to SDK

export default function ProtectedRoute({ children }: { children: JSX.Element }) {
  const { isAuthenticated, loading } = useLogto();
  const location = useLocation();

  if (loading) return <div>Loading...</div>;

  if (!isAuthenticated) {
    // Redirect to /login and preserve where the user wanted to go
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
```

- Usage in routes:

```tsx
// AppRoutes.tsx
import { Routes, Route } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import LoginPage from "./pages/LoginPage";
import ProtectedRoute from "./components/ProtectedRoute";

<Routes>
  <Route path="/login" element={<LoginPage />} />
  <Route
    path="/dashboard"
    element={
      <ProtectedRoute>
        <Dashboard />
      </ProtectedRoute>
    }
  />
</Routes>
```

### 5) Login / signup / logout flows and returning to original page

- File: src/pages/LoginPage.tsx

```tsx
import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useLogto } from "@logto/react"; // adapt

export default function LoginPage() {
  const { signIn } = useLogto();
  const navigate = useNavigate();
  const location = useLocation();

  // where to return after login
  const from = (location.state as any)?.from?.pathname || "/dashboard";

  async function handleLogin() {
    // Trigger Logto sign in. The SDK may perform redirect or popup depending on config.
    await signIn({ redirectUri: process.env.LOGTO_REDIRECT_URI });

    // When SDK finishes redirect flow, app should resume and detect the authenticated state.
    // After authentication finishes, navigate to the original page.
    navigate(from, { replace: true });
  }

  return (
    <div>
      <h1>Sign in</h1>
      <button onClick={handleLogin}>Sign in</button>
    </div>
  );
}
```

- Logout (clear client/session and optionally call provider logout endpoint):

```ts
// In a header or account menu component
const { signOut } = useLogto();

async function handleLogout() {
  await signOut({ postLogoutRedirectUri: process.env.LOGTO_LOGOUT_REDIRECT_URI });
  // Optionally navigate to public home page
}
```

### 6) Attach tokens to API requests (securely)

- Preferred pattern: Request-time retrieval of a fresh access token from the SDK; attach the token to requests and avoid persisting tokens in localStorage.

- Example using axios interceptor:

```ts
import axios from "axios";
import { logtoClient } from "./auth/logtoClient";

const api = axios.create({ baseURL: process.env.API_BASE_URL });

api.interceptors.request.use(async (config) => {
  try {
    // Use the SDK to request a current access token for the required scope/audience
    const token = await logtoClient.getAccessToken({ scope: "openid profile email" });
    if (token) {
      config.headers = config.headers ?? {};
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch (err) {
    // If token retrieval fails, optionally redirect to /login or let caller handle the 401
    console.error("Failed to get access token", err);
  }
  return config;
});

export default api;
```

- If using fetch, wrap fetch in a helper that adds Authorization header similarly.

Backend security note: Backend APIs MUST validate the token on every request (verify signature, issuer, audience, expiry). See references/REFERENCE.md for recommended validation steps.

### 7) Session refresh and failure handling

- Prefer the SDK's built-in refresh/silent renewal mechanism (PKCE + refresh token or silent iframe approach). If the SDK does not provide automatic refresh, implement a safe refresh flow:
  - Track token expiry (exp claim) and schedule a refresh a short window before expiry (e.g., 60s prior).
  - If refresh fails (network or invalid session), clear in-memory session and redirect to /login with a message.

- Example pattern (pseudo-code):

```ts
// After successful sign-in
function scheduleRefresh(expiryTimestamp: number) {
  const refreshAt = expiryTimestamp - Date.now() - 60_000; // refresh 60s before expiry
  if (refreshAt > 0) {
    setTimeout(async () => {
      try {
        await logtoClient.refresh(); // adapt to SDK method
      } catch (e) {
        // Refresh failed: clear session & force login
        logtoClient.clearSession();
        // route to /login with reason
      }
    }, refreshAt);
  }
}
```

- Failure handling checklist:
  - On 401 from API: attempt a single token refresh; if refresh fails, force logout and clear session state.
  - Avoid infinite refresh loops; limit retry attempts.

### 8) Tests (happy & failure paths)

- See examples/tests.md for concrete test examples using jest + React Testing Library to assert:
  - Protected route redirects unauthenticated users and preserves return route.
  - Authenticated users see protected content.
  - API client attaches Authorization header when token present.
  - Token refresh failure results in logout and redirect to login.

### 9) Security audit checklist (essential items)

- Do not persist access tokens or refresh tokens in localStorage/sessionStorage. Prefer SDK-managed memory or secure, HttpOnly cookies.
- Validate tokens server-side using the ID token / access token signature and claims (iss, aud, exp). Use JWKS for keys.
- Enforce short token lifetimes and refresh securely (PKCE + refresh token or silent renewal).
- Use secure redirect URIs and register them explicitly in Logto app settings.
- Use HTTPS for all requests; set secure, SameSite cookie flags if cookies are used.
- Protect against open redirect vulnerabilities: only allow redirect to whitelisted internal paths.
- Limit client-side scopes to minimum needed for API calls.
- Log auth events (sign-in, sign-out, refresh failure) with caution; do not log tokens.
- Review CORS policy on API servers: restrict allowed origins and methods.

## Examples

- See the example implementations and tests in the examples/ directory:
  - [examples/sample.md](examples/sample.md)
  - [examples/tests.md](examples/tests.md)

## Additional Resources

- SDK reference and platform-specific guidance: see [references/REFERENCE.md](references/REFERENCE.md)

