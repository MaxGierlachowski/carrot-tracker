import { beforeAll, describe, expect, test, vi } from "vitest";

/** env.ts validates at import, so give it a minimal environment first. */
beforeAll(() => {
  vi.stubEnv("POCKETBASE_URL", "http://127.0.0.1:8090");
  vi.stubEnv("POCKETBASE_ADMIN_EMAIL", "admin@example.test");
  vi.stubEnv("POCKETBASE_ADMIN_PASSWORD", "not-a-real-password");
  vi.stubEnv("PUBLIC_SITE_URL", "https://app.example.test");
});

describe("invitation email", () => {
  test("escapes the tracker and inviter names", async () => {
    const { invitationEmailHtml } = await import("./email");
    const html = invitationEmailHtml({
      to: "bob@example.test",
      trackerName: '<img src=x onerror="alert(1)">',
      inviterName: "Eve & <b>friends</b>",
      inviterEmail: "eve@example.test",
      token: "abc def",
      expiresAt: "2026-12-22T00:00:00Z",
    });
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>friends");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(html).toContain("Eve &amp; &lt;b&gt;friends&lt;/b&gt;");
    expect(html).toContain("https://app.example.test/api/invitations/confirm?token=abc%20def");
  });

  test("escapeHtml covers quotes", async () => {
    const { escapeHtml } = await import("./email");
    expect(escapeHtml(`"'<>&`)).toBe("&quot;&#39;&lt;&gt;&amp;");
  });
});
