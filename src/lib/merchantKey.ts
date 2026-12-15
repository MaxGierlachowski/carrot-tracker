/**
 * Turns a raw bank description into a stable merchant key.
 *
 * "Kartenzahlung REWE Markt GmbH Berlin 4711", "REWE SAGT DANKE 0815" and a
 * synced booking whose counterparty is "REWE Markt GmbH" are the same merchant.
 * Rules, merchant memory and the brand table all hang off the key, so every
 * variant of a merchant has to collapse to one.
 *
 * Deterministic and dependency-free (relative imports only, so the tsx
 * maintenance scripts can load it), so the client, the server, the offline
 * evaluation and recurring matching and detection all share this one key.
 *
 * The steps, in order:
 * 1. A payment processor in front of the real merchant is peeled off
 *    ("PayPal Europe S.a.r.l. et Cie S.C.A 1043.../NETFLIX" -> "NETFLIX").
 * 2. Booking-type words, labelled references, IBAN/BIC, dates and times go.
 * 3. A curated brand named anywhere in what is left wins outright.
 * 4. Otherwise tokens with digits, everything from a legal form on, and
 *    trailing city or country names are dropped; three tokens remain at most.
 */
import { type Brand, brandKey, findBrand, foldText } from "./merchantBrands";

export interface MerchantIdentity {
  /** Stable lowercase key; "" when nothing usable is left. */
  key: string;
  /** Display name: the brand's own spelling, or the key title-cased. */
  name: string;
  domain: string | null;
  brand: Brand | null;
  /** The wallet or processor the payment went through, e.g. "PayPal". */
  processor: string | null;
}

/** Processors written as `NAME *MERCHANT` or `NAME_*MERCHANT` on card statements. */
const STAR_PROCESSORS: Record<string, string> = {
  paypal: "PayPal",
  pp: "PayPal",
  sumup: "SumUp",
  zettle: "Zettle",
  izettle: "Zettle",
  sq: "Square",
  stripe: "Stripe",
  adyen: "Adyen",
  crv: "Curve",
  curve: "Curve",
  klarna: "Klarna",
  google: "Google Pay",
  lsp: "SumUp",
};

/** Wallets that wrap a card payment and say nothing about the merchant. */
const WALLET_PHRASES =
  /\b(?:mit\s+)?(?:apple\s*pay|google\s*pay|samsung\s*pay|garmin\s*pay|n26\s+spaces?)\b/gi;

/** Booking types and filler that precede or follow the merchant. */
const BOOKING_WORDS = new RegExp(
  "\\b(?:" +
    [
      "sepa[- ]?(?:basis|firmen)?lastschrift",
      "(?:erst|folge|basis|firmen)?lastschrift",
      "sepa[- ]?(?:echtzeit)?[uü]e?berweisung",
      "(?:echtzeit)?[uü]e?berweisung",
      "sepa[- ]?gutschrift",
      "gutschrift",
      "dauerauftrag",
      "kartenzahlung",
      "kartenumsatz",
      "karteneinsatz",
      "debitkartenzahlung",
      "debit\\s?card",
      "card\\s+(?:payment|transaction|purchase)",
      "bezahlung\\s+karte",
      "bezahlung",
      "abbuchung",
      "einzug",
      "lastschrifteinzug",
      "zahlung",
      "lsv",
      "umbuchung",
      "zahlungseingang",
      "zahlungsausgang",
      "einkauf",
      "girocard",
      "maestro",
      "mastercard",
      "visa",
      "vpay",
      "kontaktlos",
      "contactless",
      "pos",
      "ec",
      "nfc",
      "iban",
      "bic",
      "sagt\\s+danke",
      "dankt",
      "vielen\\s+dank",
      "danke",
      "filiale",
      "fil",
    ].join("|") +
    ")\\b",
  "gi",
);

/** Labels whose value runs to the end: the rest is remittance prose. */
const TRAILING_LABELS =
  /\b(?:verwendungszweck|zahlungsreferenz|svwz\+|buchungstext|zahlungsgrund)\b.*$/i;

/** A label followed by an identifier that contains at least one digit. */
const LABELLED_REFERENCE = new RegExp(
  "\\b(?:" +
    [
      "eref",
      "mref",
      "cred",
      "kref",
      "abwa",
      "abwe",
      "kd[- ]?nr",
      "kd",
      "kundennr",
      "kundennummer",
      "kunden[- ]?nr",
      "vertragsnr",
      "vertragsnummer",
      "vertrag",
      "rechnungsnr",
      "rechnung",
      "rg[- ]?nr",
      "rg",
      "re[- ]?nr",
      "mandatsref(?:erenz)?",
      "mandats?[- ]?id",
      "mandat",
      "gl(?:ae|ä)ubiger[- ]?id",
      "ci",
      "end[- ]?to[- ]?end[- ]?ref(?:erenz)?",
      "referenz",
      "ref",
      "belegnr",
      "beleg",
      "bestellnr",
      "bestellung",
      "order",
      "invoice",
      "terminal",
      "term",
      "tid",
      "kartennr",
      "karte",
      "card",
      "trace",
      "auftrag",
      "nr",
      "no",
    ].join("|") +
    ")(?![a-zäöü])\\.?\\s*[:.#+]?\\s*[\\w/.-]*\\d[\\w/.-]*",
  "gi",
);

const IBAN = /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){2,7}(?:\s?[A-Z0-9]{1,4})?\b/gi;

/** BICs: 8 or 11 characters with a country code at positions 5-6. Only removed
 *  when they carry a digit or the XXX branch, since a plain 8-letter word
 *  ("VODAFONE") has the same shape. */
const BIC = /\b[A-Z]{4}(?:DE|AT|CH|NL|LU|FR|IE|GB|BE|IT|ES|PL|SE|DK)[A-Z0-9]{2}(?:[A-Z0-9]{3})?\b/g;

const DATES_AND_TIMES = [
  /\b\d{1,4}[./-]\d{1,2}[./-]\d{2,4}\b/g,
  /\b\d{1,2}\.\d{1,2}\.?(?=\s|$)/g,
  /\b\d{1,2}:\d{2}(?::\d{2})?\b/g,
];

/** `netflix.com/bill` -> `netflix`. */
const DOMAIN =
  /\b(?:www\.)?([a-z0-9-]+)\.(?:com|de|at|ch|eu|net|org|io|co\.uk|co|nl|fr|it|es|lu|ie|be|pl|se|dk|app|tv|fm)\b(?:\/\S*)?/gi;

const LEGAL_FORMS = new Set([
  "gmbh",
  "mbh",
  "gmbh&co",
  "&co",
  "ag",
  "se",
  "kg",
  "kgaa",
  "ohg",
  "gbr",
  "ug",
  "ek",
  "eg",
  "ev",
  "bv",
  "nv",
  "sarl",
  "sa",
  "sca",
  "cie",
  "ltd",
  "limited",
  "inc",
  "llc",
  "plc",
  "corp",
  "srl",
  "spa",
  "oy",
  "ab",
  "aps",
  "as",
  "holding",
]);

/** Dotted legal forms, collapsed before tokenizing: "S.a.r.l." -> "sarl". */
const DOTTED_LEGAL_FORMS: Array<[RegExp, string]> = [
  [/\bs\.\s?a\.\s?r\.\s?l\.?/gi, " sarl "],
  [/\bs\.\s?c\.\s?a\.?/gi, " sca "],
  [/\bs\.\s?a\.(?=\s|$)/gi, " sa "],
  [/\bb\.\s?v\.?/gi, " bv "],
  [/\bn\.\s?v\.?/gi, " nv "],
  [/\be\.\s?k\.?/gi, " ek "],
  [/\be\.\s?v\.?/gi, " ev "],
  [/\bs\.\s?r\.\s?l\.?/gi, " srl "],
  [/\bs\.\s?p\.\s?a\.?/gi, " spa "],
  [/\bco\.\s?kg\b/gi, " kg "],
];

const PLACES = new Set([
  "berlin",
  "hamburg",
  "muenchen",
  "munich",
  "koeln",
  "cologne",
  "frankfurt",
  "stuttgart",
  "duesseldorf",
  "dortmund",
  "essen",
  "leipzig",
  "bremen",
  "dresden",
  "hannover",
  "nuernberg",
  "duisburg",
  "bochum",
  "wuppertal",
  "bielefeld",
  "bonn",
  "muenster",
  "mannheim",
  "karlsruhe",
  "augsburg",
  "wiesbaden",
  "mainz",
  "kiel",
  "potsdam",
  "freiburg",
  "heidelberg",
  "regensburg",
  "wien",
  "vienna",
  "graz",
  "linz",
  "salzburg",
  "innsbruck",
  "klagenfurt",
  "villach",
  "wels",
  "st",
  "poelten",
  "dornbirn",
  "bregenz",
  "zuerich",
  "zurich",
  "basel",
  "bern",
  "genf",
  "luzern",
  "amsterdam",
  "luxembourg",
  "luxemburg",
  "dublin",
  "london",
  "paris",
  "stockholm",
  "main",
  "am",
  "de",
  "deu",
  "at",
  "aut",
  "ch",
  "che",
  "nl",
  "nld",
  "lu",
  "lux",
  "ie",
  "irl",
  "fr",
  "gb",
  "us",
  "it",
  "es",
  "be",
  "se",
  "germany",
  "deutschland",
  "austria",
  "oesterreich",
]);

/** "Überweisung an Hans Meier": the preposition is not part of the name. */
const LEADING_FILLER = new Set(["an", "von", "bei", "to", "from", "at", "fuer", "for"]);

const MAX_KEY_TOKENS = 3;

/** Text that names the real merchant behind a processor, or null. */
function peelProcessor(text: string): { inner: string; processor: string } | null {
  // PayPal remittance lines: "PP.1234.PP . Spotify AB, Ihr Einkauf bei Spotify AB"
  const purchase = /\bihr(?:e)?\s+(?:einkauf|zahlung|bestellung)\s+(?:bei|an)\s+(.+)$/i.exec(text);
  if (purchase?.[1]) {
    const processor = /paypal|\bpp\./i.test(text) ? "PayPal" : "Klarna";
    return { inner: purchase[1], processor };
  }

  // "PayPal Europe S.a.r.l. et Cie S.C.A 1043.../NETFLIX"
  const paypalSlash = /\bpaypal\b[^/]*\/+\s*(.+)$/i.exec(text);
  if (paypalSlash?.[1]) return { inner: paypalSlash[1], processor: "PayPal" };

  // "PAYPAL *SPOTIFY", "SumUp *Baeckerei", "Zettle_*Cafe", "CRV*REWE"
  const star = /^\s*([a-z]+)\s*_?\s*\*\s*(.+)$/i.exec(text);
  const processor = star ? STAR_PROCESSORS[star[1]!.toLowerCase()] : undefined;
  if (star && processor) return { inner: star[2]!, processor };

  return null;
}

function stripNoise(text: string): string {
  let out = text.replace(WALLET_PHRASES, " ");
  // Labelled remittance prose only goes when something precedes it.
  out = out.replace(TRAILING_LABELS, (match, offset: number) => (offset > 0 ? " " : match));
  out = out.replace(LABELLED_REFERENCE, " ");
  out = out.replace(IBAN, " ").replace(BIC, " ");
  for (const re of DATES_AND_TIMES) out = out.replace(re, " ");
  out = out.replace(DOMAIN, " $1 ");
  for (const [re, replacement] of DOTTED_LEGAL_FORMS) out = out.replace(re, replacement);
  out = out.replace(/\bet\s+cie\b/gi, " cie ");
  out = out.replace(BOOKING_WORDS, " ");
  return out.replace(/[*_/\\|]+/g, " ");
}

function keyTokens(folded: string): string[] {
  const tokens = folded.split(" ").filter((t) => t && !/\d/.test(t) && t !== "&");

  // A legal form ends the name: what follows is a city, a branch or a reference.
  const legal = tokens.findIndex((t, i) => i > 0 && LEGAL_FORMS.has(t));
  const kept = (legal > 0 ? tokens.slice(0, legal) : tokens).filter(
    (t) => !LEGAL_FORMS.has(t) && t.length > 1,
  );

  while (kept.length > 1 && PLACES.has(kept[kept.length - 1]!)) kept.pop();
  while (kept.length > 1 && LEADING_FILLER.has(kept[0]!)) kept.shift();
  return kept.slice(0, MAX_KEY_TOKENS);
}

function titleCase(key: string): string {
  return key
    .split(" ")
    .map((t) =>
      t.length <= 3 && !/[aeiou]/.test(t) ? t.toUpperCase() : t[0]!.toUpperCase() + t.slice(1),
    )
    .join(" ");
}

/** Who a description is about: key, display name, domain and brand. */
export function identifyMerchant(description: string): MerchantIdentity {
  const raw = (description ?? "").normalize("NFKC").replace(/\s+/g, " ").trim();
  const peeled = peelProcessor(raw);
  const processor = peeled?.processor ?? null;
  const cleaned = stripNoise(peeled ? peeled.inner : raw);

  const folded = foldText(cleaned);
  const brand = findBrand(folded);
  if (brand) {
    return { key: brandKey(brand), name: brand.name, domain: brand.domain, brand, processor };
  }

  const tokens = keyTokens(folded);
  if (!tokens.length) {
    // Only noise inside the processor wrapper: the processor is the merchant.
    const wrapper = peeled ? findBrand(foldText(processor ?? "")) : null;
    if (wrapper) {
      return {
        key: brandKey(wrapper),
        name: wrapper.name,
        domain: wrapper.domain,
        brand: wrapper,
        processor,
      };
    }
    return { key: "", name: raw.slice(0, 60), domain: null, brand: null, processor };
  }

  const key = tokens.join(" ");
  return { key, name: titleCase(key), domain: null, brand: null, processor };
}

/** Shorthand for the key alone. */
export function merchantKey(description: string): string {
  return identifyMerchant(description).key;
}

/** Character trigrams of folded text, for fuzzy merchant comparison. */
export function trigramSet(text: string): Set<string> {
  const padded = `  ${foldText(text)} `;
  const out = new Set<string>();
  for (let i = 0; i + 3 <= padded.length; i++) out.add(padded.slice(i, i + 3));
  return out;
}

/** Jaccard similarity of two trigram sets, 0..1. */
export function setSimilarity(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let shared = 0;
  for (const t of a) if (b.has(t)) shared++;
  const union = a.size + b.size - shared;
  return union ? shared / union : 0;
}

/** Jaccard similarity of character trigrams, 0..1. Cheap fuzzy matching. */
export function trigramSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  return setSimilarity(trigramSet(a), trigramSet(b));
}

/**
 * How alike two merchant keys are, 0 to 1. Used by recurring matching and
 * detection, which compare keys rather than whole descriptions.
 *
 * 1 for the same key, 0.9 when one key's words are all in the other ("netflix"
 * and "netflix tv"), 0.8 when they share a leading word of 3+ letters, a share
 * of the overlapping words otherwise, and 0.6 for run-together spellings
 * ("vodafone" and "vodafonede").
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
  const prefix = ta.some((x) =>
    tb.some((y) => x.length >= 4 && y.length >= 4 && (x.startsWith(y) || y.startsWith(x))),
  );
  return prefix ? 0.6 : 0;
}

/** The best `keySimilarity` of a key against several others. */
export function bestKeySimilarity(key: string, others: readonly string[]): number {
  let best = 0;
  for (const other of others) best = Math.max(best, keySimilarity(key, other));
  return best;
}
