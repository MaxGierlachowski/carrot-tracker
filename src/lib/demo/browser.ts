/** The web's demo: its data lives in the tab, so it outlasts moving between pages. */
import { createDemoFetch } from "./index";
import type { DemoState } from "./seed";

const STORAGE_KEY = "demo";

/** `id` names the running demo; data of an earlier one is left behind. */
export function browserDemoFetch(id: string) {
  return createDemoFetch({
    read: () => {
      const stored = sessionStorage.getItem(STORAGE_KEY);
      const demo = stored ? (JSON.parse(stored) as { id: string; state: DemoState }) : null;
      return demo?.id === id ? demo.state : null;
    },
    write: (state) => sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ id, state })),
  });
}
