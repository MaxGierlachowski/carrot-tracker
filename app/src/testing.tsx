/** Helpers for the Jest tests: a fake server and the providers screens need. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

export type Handler = (init: RequestInit) => { status?: number; body: unknown; setCookie?: string };

/** Answers fetches by path, and records what was sent. */
export function mockServer(routes: Record<string, Handler>) {
  const calls: { path: string; init: RequestInit }[] = [];
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    const path = new URL(url).pathname;
    calls.push({ path, init });
    const route = routes[`${init.method ?? "GET"} ${path}`];
    const { status = 200, body, setCookie } = route ? route(init) : { status: 404, body: {} };
    const headers = new Headers(setCookie ? { "set-cookie": setCookie } : {});
    return new Response(JSON.stringify(body), { status, headers });
  }) as unknown as typeof fetch;
  return calls;
}

export function wrap(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
