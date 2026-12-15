/**
 * Keyword category suggestion.
 *
 * Free of any backend dependency so the rules stay unit-testable and can be
 * reused wherever a description needs classifying. Statement match scoring
 * moved to `@/lib/recurring/match`, which matches by merchant key and per-series
 * tolerance instead of raw Levenshtein distance.
 */
import { foldText } from "./merchantBrands";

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
