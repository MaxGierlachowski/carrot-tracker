/**
 * A short, stable key for "who was paid", taken from a bank description.
 *
 * Bank text carries a lot around the merchant: the payment rail ("SEPA-
 * Lastschrift", "Kartenzahlung"), the processor ("PayPal Europe S.a.r.l. et
 * Cie S.C.A .../NETFLIX"), the legal form ("GmbH", "B.V.") and references
 * ("Kd-Nr 1234 Rg 2026-11"). Recurring matching and detection compare these
 * keys instead of whole descriptions, so "Netflix" and "NETFLIX INTERNATIONAL
 * B.V." are the same payee.
 *
 * Recurring-local for now; the AI work has its own normalizer in
 * `@/lib/merchantKey` and the two are meant to be unified.
 */

/** Payment processors whose real merchant follows a "/" or "bei". */
const PROCESSORS = /\b(paypal|klarna|sumup|stripe|adyen|mollie|unzer|payone|computop)\b/i;

/** Words that describe how money moved, not to whom. */
const NOISE = new Set([
  "sepa",
  "lastschrift",
  "basislastschrift",
  "firmenlastschrift",
  "kartenzahlung",
  "kartenumsatz",
  "kartenzahlung",
  "debitkarte",
  "kreditkarte",
  "gutschrift",
  "ueberweisung",
  "uberweisung",
  "echtzeitueberweisung",
  "dauerauftrag",
  "einzug",
  "abbuchung",
  "zahlung",
  "einkauf",
  "ihr",
  "bei",
  "von",
  "an",
  "fuer",
  "fur",
  "und",
  "der",
  "die",
  "das",
  "card",
  "payment",
  "purchase",
  "debit",
  "credit",
  "transfer",
  "pos",
  "visa",
  "mastercard",
  "maestro",
  "girocard",
  "ec",
  "lsv",
  "online",
  // References and their labels.
  "kd",
  "kdnr",
  "kundennr",
  "kunden",
  "nr",
  "rg",
  "rgnr",
  "rechnung",
  "re",
  "ref",
  "eref",
  "mref",
  "svwz",
  "abwa",
  "mandat",
  "vertrag",
  "vertragsnr",
  "end",
  "to",
  "endtoendid",
  "notprovided",
  // Legal forms.
  "gmbh",
  "ag",
  "kg",
  "ohg",
  "ug",
  "co",
  "kgaa",
  "mbh",
  "bv",
  "nv",
  "sa",
  "sarl",
  "sca",
  "se",
  "srl",
  "spa",
  "ab",
  "as",
  "oy",
  "ltd",
  "limited",
  "inc",
  "llc",
  "plc",
  "corp",
  "eu",
  "ev",
  "et",
  "cie",
  // Generic geography and web noise.
  "international",
  "europe",
  "deutschland",
  "germany",
  "austria",
  "oesterreich",
  "osterreich",
  "de",
  "at",
  "com",
  "www",
  "net",
  "bill",
  "billing",
]);

/** At most this many words make up a key; the rest is usually detail. */
const MAX_TOKENS = 3;

function asciiFold(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "");
}

/** The part of a processor booking that names the real merchant. */
function unwrapProcessor(text: string): string {
  if (!PROCESSORS.test(text)) return text;
  const slash = text.lastIndexOf("/");
  if (slash >= 0 && slash < text.length - 1) return text.slice(slash + 1);
  const bei = /\bbei\s+(.+)$/i.exec(text);
  return bei ? bei[1]! : text;
}

/** The significant words of a description, in order. */
export function merchantTokens(description: string): string[] {
  const text = asciiFold(unwrapProcessor(description))
    // Dotted abbreviations ("s.a.r.l.", "b.v.") collapse to one word.
    .replace(/\b(?:[a-z]\.)+[a-z]?\b\.?/g, (m) => m.replace(/\./g, ""));
  const out: string[] = [];
  for (const word of text.split(/[^a-z0-9]+/)) {
    if (word.length < 2 || /\d/.test(word) || NOISE.has(word)) continue;
    if (!out.includes(word)) out.push(word);
    if (out.length === MAX_TOKENS) break;
  }
  return out;
}

export function merchantKey(description: string): string {
  return merchantTokens(description).join(" ");
}

/**
 * How alike two payees are, 0 to 1.
 *
 * 1 for the same key, 0.9 when one key's words are all in the other ("netflix"
 * and "netflix tv"), 0.8 when they share the leading word, and a share of the
 * overlapping words otherwise.
 */
export function keySimilarity(a: string, b: string): number {
  const ta = a ? a.split(" ") : [];
  const tb = b ? b.split(" ") : [];
  if (!ta.length || !tb.length) return 0;
  if (a === b) return 1;
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  if (short.every((t) => long.includes(t))) return 0.9;
  if (ta[0] === tb[0] && ta[0]!.length >= 3) return 0.8;
  const shared = short.filter((t) => long.includes(t)).length;
  if (shared) return 0.7 * (shared / short.length);
  // "vodafone" and "vodafonede" style run-togethers.
  const prefix = ta.some((x) =>
    tb.some((y) => x.length >= 4 && y.length >= 4 && (x.startsWith(y) || y.startsWith(x))),
  );
  return prefix ? 0.6 : 0;
}

/** The best similarity of a key against any of several known descriptions' keys. */
export function bestKeySimilarity(key: string, others: readonly string[]): number {
  let best = 0;
  for (const other of others) best = Math.max(best, keySimilarity(key, other));
  return best;
}
