# Example: End-to-end flow (protect a dashboard route)

Scenario: User attempts to open `/dashboard`. They are not authenticated, so the app redirects them to Logto. After signing in, they are returned to `/dashboard`. The dashboard then calls `/api/reports` with a valid access token. User logs out; the refresh cookie is cleared and the provider session terminated.

1) User opens `/dashboard`
- ProtectedRoute detects no active session and calls `signIn()` with state `{ returnTo: '/dashboard' }`.

2) User signs in at Logto
- Logto redirects to `/auth/callback` with an authorization code and SDK state.
- Frontend `AuthCallback` calls SDK handler (or posts code to backend) to finish exchange.

3) Post-login redirect
- The SDK/handler reads the `state.returnTo` and navigates the user to `/dashboard`.

4) Dashboard requests data
- Dashboard uses `fetchWithAuth('/api/reports')` which attaches the access token as `Authorization: Bearer <token>`.
- If the access token is expired, `fetchWithAuth` will call `/api/auth/refresh` to obtain a new access token and retry the request.

5) Logout
- User clicks "Log out" → frontend clears memory state and calls `/api/auth/logout` to clear the httpOnly refresh cookie.
- Optionally, frontend redirects to Logto's end_session endpoint so the provider session is terminated.

Acceptance criteria mapping:
- AC1 (Protected route requires login): Achieved by `ProtectedRoute` using SDK `isAuthenticated` and redirecting to Logto when missing.
- AC2 (Return to requested page after login): Achieved by preserving `returnTo` in state during the initial redirect and restoring on the callback.

