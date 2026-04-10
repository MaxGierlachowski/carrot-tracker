# Examples: client integration snippets

This file contains concrete example snippets you can adapt in your repo.

## Example: ProtectedRoute (React Router v6)

```tsx
// src/components/ProtectedRoute.tsx
import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useLogto } from "@logto/react"; // adapt import

export default function ProtectedRoute({ children }: { children: JSX.Element }) {
  const { isAuthenticated, loading } = useLogto();
  const location = useLocation();

  if (loading) return <div>Loading...</div>;
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />;

  return children;
}
```

## Example: Axios interceptor for token attachment

```ts
// src/lib/api.ts
import axios from "axios";
import { logtoClient } from "../auth/logtoClient";

const api = axios.create({ baseURL: process.env.API_BASE_URL });

api.interceptors.request.use(async (config) => {
  try {
    const token = await logtoClient.getAccessToken({ scope: "openid profile email" });
    if (token) config.headers = { ...config.headers, Authorization: `Bearer ${token}` };
  } catch (e) {
    // token retrieval failed; let caller handle failures or trigger sign-in
  }
  return config;
});

export default api;
```

## Example: Login page that returns user to original route

```tsx
// src/pages/LoginPage.tsx
import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useLogto } from "@logto/react";

export default function LoginPage() {
  const { signIn } = useLogto();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as any)?.from?.pathname || "/dashboard";

  async function handleLogin() {
    await signIn({ redirectUri: process.env.LOGTO_REDIRECT_URI });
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

