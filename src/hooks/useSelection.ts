import { useCallback, useMemo, useRef, useState } from "react";

/**
 * Multi-select over a list of ids: toggle one, Shift-click a range from the
 * last clicked row, select all, clear. Ids that leave the list (another page,
 * a new filter, a deletion) drop out of the selection.
 */
export function useSelection(ids: readonly string[]) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const anchor = useRef<string | null>(null);

  const selected = useMemo(() => new Set(ids.filter((id) => picked.has(id))), [ids, picked]);

  const toggle = useCallback(
    (id: string, { range = false } = {}) => {
      const from = anchor.current ? ids.indexOf(anchor.current) : -1;
      const to = ids.indexOf(id);
      setPicked((previous) => {
        const next = new Set(previous);
        const isSelecting = !previous.has(id);
        const span =
          range && from >= 0 && to >= 0
            ? ids.slice(Math.min(from, to), Math.max(from, to) + 1)
            : [id];
        for (const each of span) {
          if (isSelecting) next.add(each);
          else next.delete(each);
        }
        return next;
      });
      anchor.current = id;
    },
    [ids],
  );

  const isAllSelected = ids.length > 0 && selected.size === ids.length;

  const toggleAll = useCallback(() => {
    setPicked(isAllSelected ? new Set() : new Set(ids));
  }, [ids, isAllSelected]);

  const clear = useCallback(() => {
    setPicked(new Set());
    anchor.current = null;
  }, []);

  return { selected, toggle, toggleAll, isAllSelected, clear };
}
