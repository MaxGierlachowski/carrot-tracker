/**
 * Pure scoring for statement matching and keyword category suggestion.
 *
 * Free of any backend dependency so the rules stay unit-testable and can be
 * reused wherever a description needs classifying.
 */
import { foldText } from "./merchantBrands";
import type { ParsedTransaction } from "./parsers/types";

function levenshteinDistance(str1: string, str2: string): number {
  const m = str1.length;
  const n = str2.length;
  const dp: number[][] = Array(m + 1)
    .fill(null)
    .map(() => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (str1[i - 1] === str2[j - 1]) {
        dp[i]![j] = dp[i - 1]![j - 1]!;
      } else {
        dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + 1)!;
      }
    }
  }

  return dp[m]![n]!;
}

function normalizeDescription(description: string): string {
  return description
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ") // remove special chars
    .replace(/\s+/g, " ") // normalize whitespace
    .replace(/\b(pos|check|card|purchase|payment)\b/g, "") // remove common prefixes
    .trim();
}

function calculateDescriptionSimilarity(desc1: string, desc2: string): number {
  const normalized1 = normalizeDescription(desc1);
  const normalized2 = normalizeDescription(desc2);

  if (normalized1 === normalized2) return 1.0;

  const maxLength = Math.max(normalized1.length, normalized2.length);
  if (maxLength === 0) return 0.0;

  const distance = levenshteinDistance(normalized1, normalized2);
  return 1 - distance / maxLength;
}

function calculateDateSimilarity(csvDate: string, transactionDate: string): number {
  const csv = new Date(csvDate);
  const transaction = new Date(transactionDate);
  const diffDays = Math.abs((csv.getTime() - transaction.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 1.0;
  if (diffDays <= 1) return 0.9;
  if (diffDays <= 3) return 0.7;
  if (diffDays <= 7) return 0.5;
  return 0.0;
}

function calculateAmountSimilarity(csvAmount: number, transactionAmount: number): number {
  const csvAbs = Math.abs(csvAmount);
  const transactionAbs = Math.abs(transactionAmount);

  if (csvAbs === transactionAbs) return 1.0;

  const diff = Math.abs(csvAbs - transactionAbs);
  const avg = (csvAbs + transactionAbs) / 2;

  // Within 1%: excellent match
  if (diff / avg <= 0.01) return 1.0;
  // Within 5%: good match
  if (diff / avg <= 0.05) return 0.9;
  // Within 10%: acceptable match
  if (diff / avg <= 0.1) return 0.7;
  // Within 20%: poor match
  if (diff / avg <= 0.2) return 0.5;

  return 0.0;
}

export function calculateMatchConfidence(
  csvTransaction: ParsedTransaction,
  existingAmount: number,
  existingDate: string,
  existingDescription: string,
): number {
  const descriptionScore = calculateDescriptionSimilarity(
    csvTransaction.description,
    existingDescription,
  );
  const dateScore = calculateDateSimilarity(csvTransaction.date, existingDate);
  const amountScore = calculateAmountSimilarity(csvTransaction.amount, existingAmount);

  // Weight the scores
  // Exact amount match is strong signal (40%)
  // Date proximity matters (30%)
  // Description similarity (30%)
  const confidence = amountScore * 0.4 + dateScore * 0.3 + descriptionScore * 0.3;

  return Math.round(confidence * 100);
}

// ------------------------------------------------------ keyword suggestion

/**
 * Keywords per default category, German and English.
 *
 * A plain entry must match a whole token, so "gas" does not fire on
 * "Gasthaus" and "bar" not on "Barzahlung". An entry ending in `*` is a stem
 * matched anywhere in a token, which is what German compounds need:
 * "versicherung*" catches "Haftpflichtversicherung", "apotheke*" catches
 * "Stadtapotheke". Text is folded first (umlauts spelled out), so entries are
 * written folded too.
 */
const EXPENSE_KEYWORDS: Record<string, string[]> = {
  food: [
    "restaurant*",
    "ristorante",
    "trattoria",
    "pizzeria*",
    "pizza*",
    "imbiss*",
    "doener*",
    "kebab*",
    "sushi*",
    "burger*",
    "bistro*",
    "cafe",
    "caffe",
    "coffee*",
    "kaffee*",
    "baeckerei*",
    "backstube*",
    "konditorei*",
    "metzgerei*",
    "fleischerei*",
    "supermarkt*",
    "lebensmittel*",
    "getraenke*",
    "grocery",
    "groceries",
    "food",
    "gasthaus*",
    "gasthof*",
    "wirtshaus*",
    "brauhaus*",
    "kantine*",
    "mensa",
    "bar",
    "pub",
    "eatery",
    "takeaway",
    "lieferservice*",
  ],
  transport: [
    "tankstelle*",
    "tanken",
    "kraftstoff*",
    "fuel",
    "gas station",
    "parkhaus*",
    "parken",
    "parking",
    "parkschein*",
    "taxi*",
    "fahrkarte*",
    "fahrschein*",
    "ticket*automat*",
    "deutschlandticket*",
    "verkehrsbetrieb*",
    "verkehrsverbund*",
    "nahverkehr*",
    "bahnhof*",
    "maut*",
    "vignette*",
    "toll",
    "transit",
    "train",
    "bus",
    "carsharing*",
    "autowerkstatt*",
    "werkstatt*",
    "reifen*",
    "kfz*",
    "airline*",
    "flughafen*",
    "airport*",
  ],
  shopping: [
    "kaufhaus*",
    "warenhaus*",
    "baumarkt*",
    "elektronik*",
    "moebel*",
    "buchhandlung*",
    "drogerie*",
    "schuh*",
    "mode",
    "fashion",
    "boutique*",
    "onlineshop*",
    "shop",
    "store",
    "versand*",
    "marketplace",
  ],
  bills: [
    "miete",
    "kaltmiete*",
    "warmmiete*",
    "nebenkosten*",
    "hausgeld*",
    "strom*",
    "energie*",
    "stadtwerke*",
    "gasversorgung*",
    "wasser*",
    "fernwaerme*",
    "internet*",
    "mobilfunk*",
    "telefon*",
    "versicherung*",
    "insurance",
    "rent",
    "mortgage",
    "utility",
    "utilities",
    "electricity",
    "abonnement*",
    "abo",
    "subscription*",
    "mitgliedsbeitrag*",
    "beitrag",
    "rundfunk*",
    "kredit*",
    "darlehen*",
    "rate",
    "steuer*",
    "finanzamt*",
    "kontofuehrung*",
    "gebuehr*",
  ],
  entertainment: [
    "kino*",
    "cinema*",
    "theater*",
    "theatre",
    "konzert*",
    "concert*",
    "museum*",
    "zoo",
    "tierpark*",
    "freizeitpark*",
    "schwimmbad*",
    "therme*",
    "bowling*",
    "festival*",
    "tickets",
    "games",
    "game",
    "spiele*",
    "streaming",
    "hotel*",
    "hostel*",
    "pension",
    "ferienwohnung*",
  ],
  health: [
    "apotheke*",
    "pharmacy",
    "arzt*",
    "aerzt*",
    "zahnarzt*",
    "praxis*",
    "klinik*",
    "krankenhaus*",
    "hospital*",
    "physiotherap*",
    "optiker*",
    "fielmann",
    "krankenkasse*",
    "fitness*",
    "fitnessstudio*",
    "gym",
    "yoga*",
    "doctor",
    "medical",
    "health",
  ],
};

const INCOME_KEYWORDS: Record<string, string[]> = {
  salary: [
    "gehalt*",
    "lohn",
    "loehne",
    "bezuege*",
    "entgelt*",
    "besoldung*",
    "salary",
    "payroll",
    "wage",
    "wages",
  ],
  freelance: ["honorar*", "rechnung*", "invoice", "freelance*", "consulting", "beratung*"],
  investment: [
    "zinsen",
    "zins*",
    "dividende*",
    "dividend*",
    "ausschuettung*",
    "ertrag*",
    "kapitalertrag*",
    "interest",
    "depot*",
  ],
  rental: ["mieteinnahme*", "miete", "untermiete*", "rent"],
  refund: [
    "erstattung*",
    "rueckerstattung*",
    "rueckzahlung*",
    "retoure*",
    "gutschrift*",
    "storno*",
    "refund*",
    "rebate",
    "cashback",
    "chargeback",
  ],
  gift: ["geschenk*", "gift", "geburtstag*"],
};

interface CompiledKeyword {
  category: string;
  text: string;
  stem: boolean;
}

function compile(table: Record<string, string[]>): CompiledKeyword[] {
  return Object.entries(table).flatMap(([category, words]) =>
    words.map((w) => ({
      category,
      stem: w.endsWith("*"),
      text: w.replace(/\*$/, "").replace(/\*/g, ""),
    })),
  );
}

const compiledExpense = compile(EXPENSE_KEYWORDS);
const compiledIncome = compile(INCOME_KEYWORDS);

/** Index of the first token the keyword matches, or -1. */
function position(tokens: string[], k: CompiledKeyword): number {
  if (k.stem) return tokens.findIndex((t) => t.includes(k.text));
  const words = k.text.split(" ");
  return tokens.findIndex((_, i) => words.every((w, j) => tokens[i + j] === w));
}

/**
 * A default category guessed from keywords in the description, or undefined.
 * The last resort of the categorization pipeline, after rules, history,
 * the AI and the brand table.
 */
export function suggestCategory(description: string, isIncome: boolean): string | undefined {
  const folded = foldText(description ?? "");
  if (!folded) return undefined;
  const tokens = folded.split(" ");

  // The keyword that appears first wins: "Kino am Ostbahnhof" is a cinema,
  // not a station.
  let best: { category: string; at: number } | null = null;
  for (const k of isIncome ? compiledIncome : compiledExpense) {
    const at = position(tokens, k);
    if (at >= 0 && (!best || at < best.at)) best = { category: k.category, at };
  }
  if (best) return best.category;
  return undefined;
}
