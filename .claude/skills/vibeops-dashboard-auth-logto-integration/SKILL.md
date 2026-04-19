---
name: dashboard-auth-logto-integration
description: Integrates Logto authentication into a dashboard application: protects frontend dashboard routes, handles sign-in/sign-up, manages sessions and renewals, and secures backend API calls using Logto-issued tokens. Use when adding Logto-based auth to SPA or server-rendered dashboards, protecting routes like /dashboard, /reports, /settings, or when implementing return-to-requested-page, logout, or token validation flows.
compatibility: Node 18+, React 18+, Next.js 13+ or Express-compatible backends
metadata:
  author: example-org
  version: "1.0"
argument-hint: "[route]"
---

# Dashboard Auth with Logto

## Quick Start

1. Create a Logto tenant and register your dashboard app. Collect: clientId, redirectUri, logoutUri, and issuer (Logto tenant URL).
2. Add required environment variables to your app (see references/REFERENCE.md).
3. Wrap your app with Logto's React provider (or server adapter) and render sign-in UI where needed.
4. Protect dashboard routes with client-side guards or a server middleware (Next.js middleware example provided).
5. Use the access token (Authorization: Bearer <token>) for protected API calls and validate tokens on the backend.

## Workflow / Instructions

This section describes a recommended, production-ready workflow. Follow each step in order and use the provided code examples.

### 1) Configure Logto (tenant + app)

- Create an application in your Logto tenant.
- Configure redirect URIs used by your app (e.g., https://app.example.com/api/auth/callback) and logout URIs.
- Note the clientId and issuer URL; you'll need them as env variables.

Required environment variables (names are examples; adapt to your project):
- LOGTO_ISSUER
- LOGTO_CLIENT_ID
- LOGTO_REDIRECT_URI
- LOGTO_LOGOUT_URI
- LOGTO_AUDIENCE (optional: API audience)

(See references/REFERENCE.md for details.)

### 2) Frontend: Install and initialize Logto React SDK

Use Logto's official React adapter (e.g., @logto/react or logto-react). Wrap your root with the provider.

Example (Next.js app layout.tsx or _app.tsx):

```tsx
// src/app/layout.tsx (simplified)
import { LogtoProvider } from "@logto/react";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html>
      <body>
        <LogtoProvider
          baseUrl={process.env.LOGTO_ISSUER!}
          clientId={process.env.LOGTO_CLIENT_ID!}
          redirectUri={process.env.LOGTO_REDIRECT_URI!}
        >
          {children}
        </LogtoProvider>
      </body>
    </html>
  );
}
```

Use Logto's prebuilt buttons or implement sign-in flows using the SDK's login/logout helpers.

Example sign-in button (React):

```tsx
import { useLogto } from "@logto/react";

export function SignInButton() {
  const logto = useLogto();
  return <button onClick={() => logto.signIn()}>Sign in</button>;
}
```

### 3) Protect routes (client and server options)

Option A: Client-side guard (React HOC or route wrapper)

```tsx
import { useLogtoState } from "@logto/react";

export function requireAuth(Component: React.ComponentType) {
  return function Protected(props: any) {
    const { isAuthenticated } = useLogtoState();
    if (!isAuthenticated) return <SignInRedirector />; // show sign-in or redirect
    return <Component {...props} />;
  };
}
```

Example redirector that preserves return-to path:

```tsx
import { useLogto } from "@logto/react";
import { useRouter } from "next/navigation";

function SignInRedirector() {
  const logto = useLogto();
  const router = useRouter();

  // Save current path to return after login
  const returnTo = typeof window !== "undefined" ? window.location.pathname : "/";

  return (
    <div>
      <p>You must sign in to continue.</p>
      <button onClick={() => logto.signIn({ state: JSON.stringify({ returnTo }) })}>
        Sign in
      </button>
    </div>
  );
}
```

Option B: Server-side middleware (Next.js example)

```ts
// middleware.ts (Next.js)
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(req: NextRequest) {
  const token = req.cookies.get("logto_session")?.value; // adjust to storage method
  const url = req.nextUrl.clone();

  if (!token && url.pathname.startsWith("/dashboard")) {
    // Redirect to the login page with returnUrl
    url.pathname = "/login";
    url.searchParams.set("returnTo", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}
```

Notes:
- Prefer SDK-managed sessions (HTTP-only cookies or secure in-memory) rather than localStorage when possible.
- Decide on cookie vs in-memory SDK storage based on whether server-side rendering needs access to the session.

### 4) Token usage: calling protected APIs from the frontend

- Use the SDK to retrieve an access token with the required scopes.
- Add Authorization: Bearer <access_token> header to API calls.

Example fetch wrapper:

```ts
import { useLogto } from "@logto/react";

async function callApi(endpoint: string) {
  const logto = useLogto();
  const accessToken = await logto.getAccessToken({ scope: "openid profile email" });
  const res = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return res.json();
}
```

### 5) Backend: validating Logto tokens

- Validate JWT signature (use jwks or jose library), issuer, audience, and expiration.
- Validate required scopes/claims for the endpoint.

Example Express middleware using jose (concise):

```ts
// verifyToken.ts (Express)
import { jwtVerify } from "jose";
import fetch from "node-fetch";

const issuer = process.env.LOGTO_ISSUER!;
const audience = process.env.LOGTO_AUDIENCE!;

let jwks: any = null;
async function getJwks() {
  if (!jwks) {
    const res = await fetch(`${issuer}/.well-known/jwks.json`);
    jwks = await res.json();
  }
  return jwks;
}

export async function verifyAccessToken(token: string) {
  const keys = await getJwks();
  // Use jose to validate token using the keys - transform jwks into a keystore
  // Example pseudo-flow: jwtVerify(token, verificationKey, { issuer, audience })
  // (Implementation detail: use jose's createLocalJWKSet or similar.)
}
```

(See references/REFERENCE.md for detailed verification checklist and recommended libraries.)

### 6) Logout

- Use the SDK's signOut or logout helper so the provider clears local session and optionally redirects to Logto's sign-out endpoint.

```tsx
const logto = useLogto();
<button onClick={() => logto.signOut({ postLogoutRedirectUri: process.env.LOGTO_LOGOUT_URI })}>
  Sign out
</button>
```

### 7) Testing and acceptance criteria

- AC1: Visiting /dashboard redirects unauthenticated users to sign-in. After successful sign-in, user returns to requested page.
- AC2: Authenticated requests to protected backend endpoints succeed with valid token; invalid tokens are rejected with 401.
- AC3: Sign out invalidates the local session and redirects to a configured post-logout page.

Checklist before shipping:
- [ ] Env variables configured for each environment (dev/staging/prod).
- [ ] Redirect and logout URIs registered in Logto app settings.
- [ ] Token validation implemented on server with issuer/audience checks.
- [ ] Return-to behavior tested for common flows.
- [ ] Session expiration/refresh tested (auto renew or reauthenticate flow).

## Examples

- See [examples/sample.md](examples/sample.md) for concrete frontend and backend examples: Next.js provider setup, middleware, protected page, and server token verification templates.

## Additional Resources

- For environment variable and security details see [references/REFERENCE.md](references/REFERENCE.md)

