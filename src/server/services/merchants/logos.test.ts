import { describe, expect, test, vi } from "vitest";

import { duckDuckGoIconUrl, findLogo, googleFaviconUrl, logoUrlFor } from "./logos";

const image = () => new Response("png", { status: 200, headers: { "content-type": "image/png" } });
const notFound = () => new Response("", { status: 404 });

describe("logo URLs", () => {
  test("normalize the domain", () => {
    expect(googleFaviconUrl("https://www.rewe.de/markt")).toBe(
      "https://www.google.com/s2/favicons?domain=rewe.de&sz=128",
    );
    expect(duckDuckGoIconUrl("lidl.de")).toBe("https://icons.duckduckgo.com/ip3/lidl.de.ico");
    expect(logoUrlFor(null)).toBeNull();
  });
});

describe("findLogo", () => {
  test("uses Google when it has an icon", async () => {
    const fetchImpl = vi.fn(async () => image());
    expect(await findLogo("rewe.de", fetchImpl)).toBe(googleFaviconUrl("rewe.de"));
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  test("falls back to DuckDuckGo", async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) =>
      String(url).includes("google") ? notFound() : image(),
    );
    expect(await findLogo("kleiner-laden.de", fetchImpl)).toBe(
      duckDuckGoIconUrl("kleiner-laden.de"),
    );
  });

  test("null when both say there is none", async () => {
    expect(
      await findLogo(
        "nothing.example",
        vi.fn(async () => notFound()),
      ),
    ).toBeNull();
  });

  test("unverified Google URL when neither can be reached", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await findLogo("rewe.de", fetchImpl)).toBe(googleFaviconUrl("rewe.de"));
  });
});
