import { describe, expect, test } from "vitest";

import { decryptSecret, encryptSecret, isEncrypted, keysFrom, maskSecret } from "./secrets";

const fromPassword = keysFrom({ POCKETBASE_ADMIN_PASSWORD: "admin-password" });
const withKey = keysFrom({
  SETTINGS_ENCRYPTION_KEY: "a-long-dedicated-settings-encryption-key",
  POCKETBASE_ADMIN_PASSWORD: "admin-password",
});

describe("settings secrets", () => {
  test("round trip, with a fresh IV every time", () => {
    const a = encryptSecret("sk-live-1234", fromPassword);
    const b = encryptSecret("sk-live-1234", fromPassword);
    expect(isEncrypted(a)).toBe(true);
    expect(a).not.toContain("sk-live");
    expect(a).not.toBe(b);
    expect(decryptSecret(a, fromPassword)).toBe("sk-live-1234");
  });

  test("a legacy clear-text value reads as itself", () => {
    expect(decryptSecret("sk-legacy-plain", fromPassword)).toBe("sk-legacy-plain");
    expect(decryptSecret("", fromPassword)).toBeNull();
  });

  test("the dedicated key encrypts; values under the password key stay readable", () => {
    const old = encryptSecret("sk-old", fromPassword);
    const fresh = encryptSecret("sk-new", withKey);
    expect(decryptSecret(old, withKey)).toBe("sk-old");
    expect(decryptSecret(fresh, withKey)).toBe("sk-new");
    expect(decryptSecret(fresh, fromPassword)).toBeNull();
  });

  test("a tampered value or a wrong key reads as absent", () => {
    const stored = encryptSecret("sk-live-1234", fromPassword);
    const tampered = stored.slice(0, -2) + (stored.endsWith("A") ? "BB" : "AA");
    expect(decryptSecret(tampered, fromPassword)).toBeNull();
    expect(decryptSecret(stored, keysFrom({ POCKETBASE_ADMIN_PASSWORD: "other-pw" }))).toBeNull();
  });

  test("needs at least one secret", () => {
    expect(() => keysFrom({})).toThrow();
  });

  test("masking shows the last four characters of a long key only", () => {
    expect(maskSecret("sk-abcdefgh1234")).toBe("••••1234");
    expect(maskSecret("short")).toBe("••••");
    expect(maskSecret(null)).toBeNull();
  });
});
