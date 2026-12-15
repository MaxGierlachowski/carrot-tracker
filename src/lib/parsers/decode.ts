/**
 * Bytes to text for bank exports.
 *
 * German and Austrian banks still hand out Windows-1252 (or Latin-1) files
 * next to UTF-8 ones, some with a byte order mark, a few as UTF-16. Reading a
 * Windows-1252 file as UTF-8 turns every umlaut into U+FFFD, so the file is
 * decoded strictly as UTF-8 first and re-read as Windows-1252 when that fails.
 */

export type TextEncodingName = "utf-8" | "utf-16le" | "utf-16be" | "windows-1252";

export function decodeBytes(bytes: Uint8Array): { text: string; encoding: TextEncodingName } {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder("utf-16le").decode(bytes.subarray(2)), encoding: "utf-16le" };
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder("utf-16be").decode(bytes.subarray(2)), encoding: "utf-16be" };
  }
  const hasUtf8Bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const body = hasUtf8Bom ? bytes.subarray(3) : bytes;
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(body), encoding: "utf-8" };
  } catch {
    // Windows-1252 is a superset of Latin-1's printable range, so it reads
    // both; WHATWG decoders map "latin1" to it anyway.
    return { text: new TextDecoder("windows-1252").decode(body), encoding: "windows-1252" };
  }
}
