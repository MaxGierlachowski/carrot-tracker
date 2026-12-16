import { describe, expect, it } from "vitest";

import { placeholderFor, planMerge, type SeriesRowLike, withAliases } from "./merge";

const real = (id: string, date: string): SeriesRowLike => ({ id, date, reconciled: true });
const synced = (id: string, date: string): SeriesRowLike => ({
  id,
  date,
  reconciled: false,
  synced: true,
});
const placeholder = (id: string, date: string): SeriesRowLike => ({
  id,
  date,
  reconciled: false,
  generated: true,
});

describe("placeholderFor", () => {
  it("picks the nearest placeholder within the tolerance", () => {
    const rows = [placeholder("a", "2026-03-01"), placeholder("b", "2026-04-01")];
    expect(placeholderFor(rows, "2026-03-03", 5)?.id).toBe("a");
  });

  it("never picks a real booking", () => {
    expect(placeholderFor([synced("a", "2026-03-01")], "2026-03-02", 5)).toBeNull();
  });

  it("ignores placeholders outside the tolerance", () => {
    expect(placeholderFor([placeholder("a", "2026-03-01")], "2026-03-10", 5)).toBeNull();
  });
});

describe("planMerge", () => {
  it("moves the rows of a series that ran before the survivor", () => {
    const keep = [synced("k1", "2026-06-01"), synced("k2", "2026-07-01")];
    const source = [synced("s1", "2026-04-01"), synced("s2", "2026-05-01")];
    expect(planMerge(keep, source, 5)).toEqual({ remove: [], move: ["s1", "s2"], detach: [] });
  });

  it("drops a merged placeholder the survivor already paid", () => {
    const keep = [synced("k1", "2026-06-02")];
    const source = [placeholder("s1", "2026-06-01")];
    expect(planMerge(keep, source, 5)).toEqual({ remove: ["s1"], move: [], detach: [] });
  });

  it("drops the survivor's placeholder a merged booking paid", () => {
    const keep = [placeholder("k1", "2026-06-01")];
    const source = [synced("s1", "2026-06-03")];
    expect(planMerge(keep, source, 5)).toEqual({ remove: ["k1"], move: ["s1"], detach: [] });
  });

  it("keeps two real bookings close together: both were paid", () => {
    const keep = [real("k1", "2026-06-01")];
    const source = [synced("s1", "2026-06-03")];
    expect(planMerge(keep, source, 5)).toEqual({ remove: [], move: ["s1"], detach: [] });
  });

  it("keeps a real booking whose date is taken as a single booking", () => {
    const keep = [real("k1", "2026-06-01")];
    const source = [synced("s1", "2026-06-01")];
    expect(planMerge(keep, source, 5)).toEqual({ remove: [], move: [], detach: ["s1"] });
  });

  it("lets a real booking take the date of the placeholder it replaces", () => {
    const keep = [placeholder("k1", "2026-06-01")];
    const source = [synced("s1", "2026-06-01")];
    expect(planMerge(keep, source, 5)).toEqual({ remove: ["k1"], move: ["s1"], detach: [] });
  });
});

describe("withAliases", () => {
  it("remembers a payee name the series does not know", () => {
    expect(withAliases("Spotify", [], ["PAYPAL *SPOTIFYAB"])).toEqual(["PAYPAL *SPOTIFYAB"]);
  });

  it("skips names that are the same payee", () => {
    expect(withAliases("Netflix", [], ["NETFLIX.COM"])).toEqual([]);
  });

  it("does not add a name twice", () => {
    expect(withAliases("Gym", ["FitX Studio"], ["FitX Studio"])).toEqual(["FitX Studio"]);
  });
});
