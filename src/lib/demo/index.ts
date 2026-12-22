/**
 * Demo mode: the whole app without an account, for app reviewers and anyone
 * curious. Stands in for `fetch` in the API client and answers every `/api`
 * call from made-up data. Nothing is sent to a server.
 */
import { t } from "@/lib/i18n";

import { answer, DemoError } from "./routes";
import { createDemoState, type DemoState } from "./seed";

/** Where the data lives between calls: memory in the app, the tab on the web. */
export interface DemoStore {
  read: () => DemoState | null;
  write: (state: DemoState) => void;
}

function parseQuery(search = ""): Record<string, string> {
  const pairs = search.split("&").filter(Boolean);
  return Object.fromEntries(
    pairs.map((pair) => pair.split("=").map((part) => decodeURIComponent(part))),
  );
}

export function createDemoFetch(store: DemoStore) {
  return async (url: string, init: RequestInit = {}): Promise<Response> => {
    const [path = "", search] = url.replace(/^.*?\/api(?=\/)/, "").split("?");
    // A copy, so an answer never changes under a screen that still shows it.
    const state = copy(store.read() ?? createDemoState());
    const body: unknown = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    const respond = (status: number, answered: unknown) =>
      new Response(JSON.stringify(answered), { status });
    try {
      const answered = answer(init.method ?? "GET", path, {
        state,
        query: parseQuery(search),
        body,
      });
      store.write(state);
      return respond(200, answered);
    } catch (err) {
      if (err instanceof DemoError) return respond(err.status, { error: err.message });
      console.error("Demo:", err);
      return respond(500, { error: t("Something went wrong") });
    }
  };
}

const copy = (state: DemoState) => JSON.parse(JSON.stringify(state)) as DemoState;
