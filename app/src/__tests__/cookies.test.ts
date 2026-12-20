import { applyCookieChanges, cookieHeader, parseSetCookie } from "~/lib/cookies";

const NOW = Date.parse("2026-12-16T12:00:00Z");

describe("parseSetCookie", () => {
  it("reads both session cookies from a header React Native joined with commas", () => {
    const header =
      "pb_auth=eyJ.abc.def; Path=/; Expires=Wed, 23 Dec 2026 12:00:00 GMT; HttpOnly; SameSite=Lax, " +
      "current_tracker_id=abc123def456ghi; Path=/; Max-Age=2592000; HttpOnly";
    expect(parseSetCookie(header, NOW)).toEqual({
      pb_auth: "eyJ.abc.def",
      current_tracker_id: "abc123def456ghi",
    });
  });

  it("treats an expired or emptied cookie as deleted", () => {
    expect(
      parseSetCookie("pb_auth=deleted; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/", NOW),
    ).toEqual({ pb_auth: null });
    expect(parseSetCookie("current_tracker_id=; Max-Age=0", NOW)).toEqual({
      current_tracker_id: null,
    });
  });

  it("ignores cookies the app does not keep", () => {
    expect(parseSetCookie("theme=dark; Path=/", NOW)).toEqual({});
    expect(parseSetCookie(null, NOW)).toEqual({});
  });
});

describe("cookie jar", () => {
  it("applies new values and deletions, and leaves the rest alone", () => {
    const jar = applyCookieChanges(
      { pb_auth: "old", current_tracker_id: "t1" },
      { pb_auth: "new", current_tracker_id: null },
    );
    expect(jar).toEqual({ pb_auth: "new" });
  });

  it("writes the Cookie request header", () => {
    expect(cookieHeader({ pb_auth: "tok", current_tracker_id: "t1" })).toBe(
      "pb_auth=tok; current_tracker_id=t1",
    );
    expect(cookieHeader({})).toBeNull();
  });
});
