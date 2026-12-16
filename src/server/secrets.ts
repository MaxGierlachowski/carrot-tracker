/**
 * Encryption at rest for the secrets a tracker stores in its settings (its
 * LiteLLM and Jev API keys).
 *
 * AES-256-GCM, stored as `enc:v1:<base64url(iv | tag | ciphertext)>`. The key
 * is derived with scrypt and a fixed salt from SETTINGS_ENCRYPTION_KEY, or,
 * when that is unset, from POCKETBASE_ADMIN_PASSWORD, so a deployment works
 * without a new variable. Reading tries every candidate key, so setting
 * SETTINGS_ENCRYPTION_KEY later keeps old values readable; they move to the
 * new key on their next save.
 *
 * A value without the prefix is a legacy clear-text key and is returned as
 * is. One that no key decrypts reads as absent: the owner enters it again.
 *
 * No environment access, so scripts can pass their own secrets.
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

const PREFIX = "enc:v1:";
const SALT = "carrot-tracker/tracker-settings/v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;

export interface SecretSources {
  SETTINGS_ENCRYPTION_KEY?: string;
  POCKETBASE_ADMIN_PASSWORD?: string;
}

const derived = new Map<string, Buffer>();

function deriveKey(secret: string): Buffer {
  let key = derived.get(secret);
  if (!key) {
    key = scryptSync(secret, SALT, 32);
    derived.set(secret, key);
  }
  return key;
}

/** The keys to try, the one to encrypt with first. */
export function keysFrom(sources: SecretSources): Buffer[] {
  const secrets = [sources.SETTINGS_ENCRYPTION_KEY, sources.POCKETBASE_ADMIN_PASSWORD];
  const present = secrets.filter((s): s is string => Boolean(s));
  if (!present.length) throw new Error("No secret to derive the settings encryption key from");
  return present.map(deriveKey);
}

export const isEncrypted = (stored: string) => stored.startsWith(PREFIX);

export function encryptSecret(plain: string, keys: readonly Buffer[]): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", keys[0]!, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

/** The clear value; legacy plain values pass through; null when unreadable. */
export function decryptSecret(stored: string, keys: readonly Buffer[]): string | null {
  if (!stored) return null;
  if (!isEncrypted(stored)) return stored;
  const raw = Buffer.from(stored.slice(PREFIX.length), "base64url");
  const iv = raw.subarray(0, IV_BYTES);
  const tag = raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const body = raw.subarray(IV_BYTES + TAG_BYTES);
  for (const key of keys) {
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
    } catch {
      // Wrong key or tampered value: try the next key.
    }
  }
  return null;
}

/** What the browser may see of a key: that it exists, and its last four characters. */
export function maskSecret(plain: string | null): string | null {
  if (!plain) return null;
  return plain.length > 8 ? `••••${plain.slice(-4)}` : "••••";
}
