# Tests: Jest + React Testing Library examples

Below are example test patterns. Mock the Logto client/hook to avoid network calls.

## 1) Protected route redirects and return-to

```ts
// __tests__/ProtectedRoute.test.tsx
import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import ProtectedRoute from "../src/components/ProtectedRoute";

// Mock the hook used by ProtectedRoute
jest.mock("@logto/react", () => ({
  useLogto: () => ({ isAuthenticated: false, loading: false }),
}));

test("redirects unauthenticated user to login and preserves return-to", () => {
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <Routes>
        <Route path="/login" element={<div>Login Page</div>} />
        <Route path="/dashboard" element={<ProtectedRoute><div>Dashboard</div></ProtectedRoute>} />
      </Routes>
    </MemoryRouter>
  );

  expect(screen.getByText(/Login Page/i)).toBeInTheDocument();
});
```

## 2) Authenticated user sees protected content

```ts
// __tests__/ProtectedRouteAuth.test.tsx
jest.mock("@logto/react", () => ({
  useLogto: () => ({ isAuthenticated: true, loading: false }),
}));

// same render logic, assert Dashboard visible
```

## 3) Axios interceptor attaches Authorization header

```ts
// __tests__/apiInterceptor.test.ts
import api from "../src/lib/api";
import { logtoClient } from "../src/auth/logtoClient";

jest.mock("../src/auth/logtoClient", () => ({
  logtoClient: {
    getAccessToken: jest.fn().mockResolvedValue("fake-access-token"),
  },
}));

test("attaches Authorization header", async () => {
  // intercept a sample request
  const req = await api.get("/test", { adapter: async (config) => ({ status: 200, data: config.headers }) });
  expect(req.data.Authorization).toBe("Bearer fake-access-token");
});
```

## 4) Refresh failure results in logout

- Mock the refresh method to throw and assert that the client clears session and app hooks redirect to /login. Use a spy on signOut/clearSession. Ensure your implementation respects a single retry attempt.

Testing notes:
- Keep mocks isolated per test to avoid leakage.
- Use a dedicated test Logto tenant or mocks for integration tests.

