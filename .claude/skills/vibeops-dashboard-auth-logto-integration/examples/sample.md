# Examples: Concrete code snippets

This file contains compact, copy-paste-ready snippets showing a minimal but practical setup for a Next.js + Logto dashboard and an Express-style API that validates tokens.

## 1) Frontend: Next.js provider + protected page

File: src/app/layout.tsx

```tsx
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

File: src/app/dashboard/page.tsx (protected)

```tsx
import { useLogtoState, useLogto } from "@logto/react";
import { useEffect } from "react";

export default function DashboardPage() {
  const { isAuthenticated } = useLogtoState();
  const logto = useLogto();

  useEffect(() => {
    if (!isAuthenticated) {
      // redirect to login and preserve returnTo
      logto.signIn({ state: JSON.stringify({ returnTo: "/dashboard" }) });
    }
  }, [isAuthenticated, logto]);

  if (!isAuthenticated) return <p>Redirecting to sign in…</p>;

  return <div>Welcome to the dashboard!</div>;
}
```

## 2) Frontend: calling protected API

```ts
// utils/api.ts
import { useLogto } from "@logto/react";

export async function fetchProtected(logto: any, pathname: string) {
  const token = await logto.getAccessToken({ scope: "openid profile email" });
  const res = await fetch(`/api${pathname}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("API error");
  return res.json();
}
```

## 3) Server: Express-style token verification (using jose)

File: server/middleware/verifyToken.ts

```ts
import { jwtVerify, createLocalJWKSet } from "jose";

const issuer = process.env.LOGTO_ISSUER!; // e.g. https://tenant.logto.app
const audience = process.env.LOGTO_AUDIENCE || process.env.LOGTO_CLIENT_ID;

const jwksUrl = `${issuer}/.well-known/jwks.json`;
const JWKS = createLocalJWKSet(new URL(jwksUrl));

export async function verifyAccessToken(token: string) {
  const { payload } = await jwtVerify(token, JWKS, {
    issuer,
    audience,
  });
  return payload; // contains claims like sub, scope, exp, etc.
}

// Express middleware
export async function requireAuth(req: any, res: any, next: any) {
  try {
    const auth = req.headers.authorization;
    if (!auth?.startsWith("Bearer ")) return res.status(401).end();
    const token = auth.slice(7);
    const payload = await verifyAccessToken(token);
    req.user = { sub: payload.sub, email: payload.email };
    next();
  } catch (err) {
    return res.status(401).end();
  }
}
```

Notes:
- jose's createLocalJWKSet handles caching and rotation for you; use it where supported.
- Replace req/res types with your framework's types (Next.js API routes, Express, Fastify, etc.).

## 4) Next.js middleware example for protected routes

File: middleware.ts

```ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(req: NextRequest) {
  const token = req.cookies.get("logto_access_token")?.value; // adapt to your session strategy
  const { pathname } = req.nextUrl;

  if (!token && pathname.startsWith("/dashboard")) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("returnTo", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}
```

## 5) Example: preserving return-to safely

When redirecting to login, encode minimal state and validate it on return:

- On redirect: send state = JSON.stringify({ returnTo: "/dashboard/reports" })
- After login completes: parse state, ensure returnTo startsWith('/') and does not contain protocol or host, then redirect

## Testing examples

- Manual test: Visit /dashboard when signed out -> should redirect to sign-in; after sign-in, should return to /dashboard.
- API test: Call /api/reports with no Authorization -> 401. Call with valid token -> 200.

