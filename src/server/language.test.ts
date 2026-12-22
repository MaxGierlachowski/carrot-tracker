import { describe, expect, it } from "vitest";

import { t } from "@/lib/i18n";

import { requestLanguage, respondIn } from "./language";

describe("requestLanguage", () => {
  it("prefers the choice over the browser, and keeps Claude's tools in English", () => {
    expect(requestLanguage("/dashboard", "en", "de-DE")).toBe("en");
    expect(requestLanguage("/dashboard", undefined, "de-DE")).toBe("de");
    expect(requestLanguage("/dashboard", "xx", "de-DE")).toBe("de");
    expect(requestLanguage("/api/mcp", "de", "de-DE")).toBe("en");
  });
});

describe("respondIn", () => {
  /** Like Astro: the text is only made once the body is read. */
  const page = async () =>
    new Response(
      new ReadableStream({
        async pull(controller) {
          await new Promise((resolve) => setTimeout(resolve, 1));
          controller.enqueue(new TextEncoder().encode(t("Cancel")));
          controller.close();
        },
      }),
      { status: 201, headers: { "Content-Type": "text/html; charset=utf-8", "X-Test": "1" } },
    );

  it("renders overlapping requests each in their own language", async () => {
    const [german, english] = await Promise.all([respondIn("de", page), respondIn("en", page)]);
    expect(await german.text()).toBe("Abbrechen");
    expect(await english.text()).toBe("Cancel");
    expect(german.status).toBe(201);
    expect(german.headers.get("X-Test")).toBe("1");
  });
});
