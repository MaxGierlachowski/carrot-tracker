/**
 * Bank statement CSV parsing.
 *
 * Built for what German and Austrian banks actually export, as well as plain
 * English CSVs: semicolon, comma or tab delimiters; Windows-1252 or UTF-8
 * (with or without BOM); preamble lines (account, period, balance) above the
 * header; German headers (Buchungstag, Betrag, Soll/Haben,
 * Auftraggeber/Empfänger, Verwendungszweck, ...); `DD.MM.YYYY`, `DD.MM.YY`,
 * ISO and slash dates; `1.234,56` amounts; separate debit and credit columns.
 * N26 and Erste/George exports are recognised by their headers like any other.
 */
import Papa from "papaparse";

import { t } from "@/lib/i18n";

import { decodeBytes } from "./decode";
import type { ColumnMapping, ParsedDocument, ParsedTransaction, ParseError } from "./types";
import {
  type DateOrder,
  type DecimalMark,
  detectDateOrder,
  detectDecimalMark,
  looksLikeDate,
  parseAmount,
  parseDate,
} from "./values";

type Row = Record<string, string>;

// ------------------------------------------------------------------ headers

/** Lower case, umlauts spelled out, punctuation turned into single spaces. */
export function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

interface ColumnRule {
  /** In priority order. Matched exactly first, then as whole words. */
  keywords: string[];
  /** A header containing any of these words is never this column. */
  exclude?: string[];
}

const RULES = {
  date: {
    keywords: [
      "buchungstag",
      "buchungsdatum",
      "booking date",
      "buchung",
      "datum",
      "date",
      "transaction date",
      "posting date",
      "date posted",
      "belegdatum",
      "valutadatum",
      "valuta",
      "wertstellung",
      "wertstellungsdatum",
      "value date",
    ],
  },
  amount: {
    keywords: [
      "betrag eur",
      "amount eur",
      "betrag",
      "amount",
      "buchungsbetrag",
      "umsatz",
      "transaction amount",
      "total",
    ],
    exclude: [
      "original",
      "ursprungsbetrag",
      "ursprung",
      "fremdwaehrung",
      "foreign",
      "saldo",
      "balance",
      "kontostand",
    ],
  },
  debit: {
    keywords: [
      "soll",
      "debit",
      "belastung",
      "ausgang",
      "ausgaben",
      "withdrawal",
      "money out",
      "paid out",
      "charge",
    ],
    exclude: ["haben"],
  },
  credit: {
    keywords: [
      "haben",
      "credit",
      "gutschrift",
      "eingang",
      "einnahmen",
      "deposit",
      "money in",
      "paid in",
      "payment received",
    ],
    exclude: ["soll", "card"],
  },
  /** Who the money went to or came from. */
  counterparty: {
    keywords: [
      "auftraggeber empfaenger",
      "beguenstigter zahlungspflichtiger",
      "partnername",
      "partner name",
      "name des partners",
      "empfaenger",
      "auftraggeber",
      "zahlungsempfaenger",
      "payee",
      "merchant",
      "counterparty",
      "beneficiary",
      "name",
    ],
    exclude: ["iban", "konto", "kontonummer", "account", "bic", "blz", "bank"],
  },
  /** The free text: remittance information, or a description. */
  description: {
    keywords: [
      "verwendungszweck",
      "payment reference",
      "description",
      "beschreibung",
      "transaktionsbeschreibung",
      "buchungs info",
      "buchungsinfo",
      "umsatztext",
      "buchungstext",
      "details",
      "memo",
      "reference",
      "transaction",
      "text",
    ],
    exclude: ["date", "datum", "amount", "betrag", "id", "nummer", "type", "typ", "referenz"],
  },
  currency: {
    keywords: ["waehrung", "currency", "whrg"],
    exclude: ["original", "fremdwaehrung", "foreign"],
  },
} satisfies Record<string, ColumnRule>;

/** A column of S/H (Soll/Haben) markers next to an unsigned amount. */
const INDICATOR_HEADERS = ["soll haben", "s h"];

const hasWord = (normalized: string, phrase: string) => ` ${normalized} `.includes(` ${phrase} `);

function findColumn(
  headers: readonly string[],
  rule: ColumnRule,
  taken: Set<string>,
): string | undefined {
  const candidates = headers.filter((h) => {
    if (taken.has(h)) return false;
    const n = normalizeHeader(h);
    return !(rule.exclude ?? []).some((word) => hasWord(n, word));
  });
  for (const keyword of rule.keywords) {
    const exact = candidates.find((h) => normalizeHeader(h) === keyword);
    if (exact) return exact;
  }
  for (const keyword of rule.keywords) {
    const partial = candidates.find((h) => hasWord(normalizeHeader(h), keyword));
    if (partial) return partial;
  }
  return undefined;
}

/** How many cells of a row read like column headers we know. */
function headerScore(cells: readonly string[]): { score: number; anchored: boolean } {
  let score = 0;
  let anchored = false;
  for (const cell of cells) {
    const n = normalizeHeader(cell);
    if (!n || n.length > 60) continue;
    for (const [name, rule] of Object.entries(RULES)) {
      if (rule.keywords.some((k) => n === k || hasWord(n, k))) {
        score++;
        if (name === "date" || name === "amount" || name === "debit" || name === "credit") {
          anchored = true;
        }
        break;
      }
    }
  }
  return { score, anchored };
}

// --------------------------------------------------------- file structure

const DELIMITERS = [";", ",", "\t"] as const;

function modalLength(rows: readonly string[][]): { length: number; count: number } {
  const counts = new Map<number, number>();
  for (const r of rows) if (r.length > 1) counts.set(r.length, (counts.get(r.length) ?? 0) + 1);
  let best = { length: 0, count: 0 };
  for (const [length, count] of counts) {
    if (count > best.count || (count === best.count && length > best.length)) {
      best = { length, count };
    }
  }
  return best;
}

/** The delimiter that splits the most lines into the same number of fields. */
export function detectDelimiter(text: string): string {
  const sample = text
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .slice(0, 40)
    .join("\n");
  let best: { delimiter: string; count: number; length: number } = {
    delimiter: ",",
    count: 0,
    length: 0,
  };
  for (const delimiter of DELIMITERS) {
    const rows = Papa.parse<string[]>(sample, { delimiter, skipEmptyLines: true }).data;
    const { length, count } = modalLength(rows);
    if (count > best.count || (count === best.count && length > best.length)) {
      best = { delimiter, count, length };
    }
  }
  return best.delimiter;
}

/**
 * Where the header is. Many exports open with lines about the account and
 * period, so the first row that reads like a header wins; failing that, the
 * first row as wide as the table.
 */
function findHeaderRow(rows: readonly string[][]): number {
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const { score, anchored } = headerScore(rows[i]!);
    if (score >= 2 && anchored) return i;
  }
  const { length } = modalLength(rows);
  const index = rows.findIndex((r) => r.length === length);
  return index === -1 ? 0 : index;
}

/** Blank and repeated headers get a name of their own, so no column is lost. */
function uniqueHeaders(cells: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return cells.map((cell, i) => {
    const base = cell.trim() || `Column ${i + 1}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base} (${n})`;
  });
}

// --------------------------------------------------------------- mapping

const nonEmpty = (values: readonly (string | undefined)[]) =>
  values.filter((v): v is string => Boolean(v && v.trim()));

function isDateColumn(values: string[]): boolean {
  const sample = nonEmpty(values).slice(0, 5);
  if (!sample.length) return false;
  return sample.filter(looksLikeDate).length >= Math.min(3, sample.length * 0.5);
}

function isAmountColumn(values: string[]): boolean {
  const sample = nonEmpty(values).slice(0, 5);
  if (!sample.length) return false;
  const numeric = sample.filter((v) => parseAmount(v, ",") !== null || parseAmount(v) !== null);
  return numeric.length >= Math.min(3, sample.length * 0.5);
}

/** Descriptions are text, and longer than a code or a short label. */
function isDescriptionColumn(values: string[]): boolean {
  const sample = nonEmpty(values).slice(0, 5);
  if (!sample.length) return false;
  const average = sample.reduce((sum, v) => sum + v.length, 0) / sample.length;
  return average > 5 && sample.some((v) => /\p{L}/u.test(v));
}

export function autoDetectColumnMapping(
  headers: readonly string[],
  rows: readonly Row[],
): ColumnMapping | undefined {
  if (!rows.length) return undefined;
  const taken = new Set<string>();
  const pick = (rule: ColumnRule) => {
    const column = findColumn(headers, rule, taken);
    if (column) taken.add(column);
    return column;
  };
  const values = (header: string) => rows.map((r) => r[header] ?? "");

  const indicatorColumn = headers.find((h) => INDICATOR_HEADERS.includes(normalizeHeader(h)));
  if (indicatorColumn) taken.add(indicatorColumn);

  let dateColumn = pick(RULES.date);
  let amountColumn = pick(RULES.amount);
  const debitColumn = amountColumn ? undefined : pick(RULES.debit);
  const creditColumn = amountColumn ? undefined : pick(RULES.credit);
  const counterpartyColumn = pick(RULES.counterparty);
  let descriptionColumn = pick(RULES.description);
  const currencyColumn = pick(RULES.currency);

  // Unlabelled files: fall back to what the values look like.
  dateColumn ??= headers.find((h) => !taken.has(h) && isDateColumn(values(h)));
  if (dateColumn) taken.add(dateColumn);
  if (!descriptionColumn && !counterpartyColumn) {
    descriptionColumn = headers.find((h) => !taken.has(h) && isDescriptionColumn(values(h)));
    if (descriptionColumn) taken.add(descriptionColumn);
  }
  if (!amountColumn && !debitColumn && !creditColumn) {
    amountColumn = headers.find((h) => !taken.has(h) && isAmountColumn(values(h)));
  }

  const description = descriptionColumn ?? counterpartyColumn;
  if (!dateColumn || !description || (!amountColumn && !debitColumn && !creditColumn)) {
    return undefined;
  }

  const mapping: ColumnMapping = { dateColumn, descriptionColumn: description };
  if (amountColumn) mapping.amountColumn = amountColumn;
  if (debitColumn) mapping.debitColumn = debitColumn;
  if (creditColumn) mapping.creditColumn = creditColumn;
  if (currencyColumn) mapping.currencyColumn = currencyColumn;
  if (counterpartyColumn && counterpartyColumn !== description) {
    mapping.counterpartyColumn = counterpartyColumn;
  }
  if (indicatorColumn && amountColumn) mapping.indicatorColumn = indicatorColumn;
  return mapping;
}

// ------------------------------------------------------------------ parse

const FORMAT_ORDER: Record<string, DateOrder> = {
  "YYYY-MM-DD": "ymd",
  "MM/DD/YYYY": "mdy",
  "DD/MM/YYYY": "dmy",
  "DD.MM.YYYY": "dmy",
};

export interface ParseOptions {
  /** Forces the order of ambiguous slash dates. */
  dateFormat?: string;
  columnMapping?: ColumnMapping;
}

function rowAmount(row: Row, mapping: ColumnMapping, decimal: DecimalMark): number | null {
  if (mapping.amountColumn) {
    const amount = parseAmount(row[mapping.amountColumn] ?? "", decimal);
    if (amount === null || !mapping.indicatorColumn) return amount;
    const marker = (row[mapping.indicatorColumn] ?? "").trim().toUpperCase();
    return marker === "S" ? -Math.abs(amount) : marker === "H" ? Math.abs(amount) : amount;
  }
  const debit = mapping.debitColumn ? parseAmount(row[mapping.debitColumn] ?? "", decimal) : null;
  const credit = mapping.creditColumn
    ? parseAmount(row[mapping.creditColumn] ?? "", decimal)
    : null;
  if (debit === null && credit === null) return null;
  // Banks disagree on whether a debit column carries a minus; the column
  // says which way the money went, so the sign in it is ignored.
  return Math.round((Math.abs(credit ?? 0) - Math.abs(debit ?? 0)) * 100) / 100;
}

/** Parses already-decoded CSV text. */
export function parseCSVText(text: string, options: ParseOptions = {}): ParsedDocument {
  const delimiter = detectDelimiter(text);
  const table = Papa.parse<string[]>(text, { delimiter, skipEmptyLines: "greedy" }).data.map(
    (cells) => cells.map((c) => c.trim()),
  );
  if (!table.length) {
    return { transactions: [], errors: [{ row: 0, message: t("The file is empty.") }], delimiter };
  }

  const headerIndex = findHeaderRow(table);
  const headers = uniqueHeaders(table[headerIndex]!);
  const rows: Array<{ line: number; row: Row }> = [];
  table.slice(headerIndex + 1).forEach((cells, i) => {
    // Footer lines ("Kontostand", a lone total) are not bookings.
    if (cells.filter(Boolean).length < 2) return;
    const row: Row = {};
    headers.forEach((h, j) => (row[h] = cells[j] ?? ""));
    rows.push({ line: headerIndex + i + 2, row });
  });

  const sampleRows = rows.slice(0, 5).map((r) => r.row);
  const mapping = options.columnMapping ?? autoDetectColumnMapping(headers, sampleRows);
  if (!mapping) {
    return {
      transactions: [],
      errors: [
        {
          row: 0,
          message: t("Could not auto-detect column mapping. Please map columns manually."),
        },
      ],
      rawHeaders: headers,
      sampleRows,
      delimiter,
    };
  }

  const column = (name: string | undefined) => (name ? rows.map((r) => r.row[name] ?? "") : []);
  const european = delimiter === ";" || /\d,\d{2}(?!\d)/.test(text);
  const dateOrder =
    FORMAT_ORDER[options.dateFormat ?? ""] ??
    detectDateOrder(column(mapping.dateColumn), european ? "dmy" : "mdy");
  const decimal = detectDecimalMark(
    [
      ...column(mapping.amountColumn),
      ...column(mapping.debitColumn),
      ...column(mapping.creditColumn),
    ],
    european ? "," : ".",
  );

  const transactions: ParsedTransaction[] = [];
  const errors: ParseError[] = [];
  for (const { line, row } of rows) {
    const rawData = JSON.stringify(row);
    const dateValue = row[mapping.dateColumn] ?? "";
    if (!dateValue) {
      errors.push({ row: line, column: mapping.dateColumn, message: t("Missing date"), rawData });
      continue;
    }
    const date = parseDate(dateValue, dateOrder);
    if (!date) {
      errors.push({
        row: line,
        column: mapping.dateColumn,
        message: t("Invalid date format: {value}", { value: dateValue }),
        rawData: dateValue,
      });
      continue;
    }

    const purpose = (row[mapping.descriptionColumn] ?? "").replace(/\s+/g, " ").trim();
    const counterparty = mapping.counterpartyColumn
      ? (row[mapping.counterpartyColumn] ?? "").replace(/\s+/g, " ").trim()
      : "";
    // The counterparty is what matching and merchants key on, as in bank
    // sync; the free text is kept alongside it.
    const description = counterparty || purpose;
    if (!description) {
      errors.push({
        row: line,
        column: mapping.descriptionColumn,
        message: t("Missing description"),
        rawData,
      });
      continue;
    }

    const amount = rowAmount(row, mapping, decimal);
    if (amount === null) {
      errors.push({
        row: line,
        column: mapping.amountColumn ?? `${mapping.debitColumn}/${mapping.creditColumn}`,
        message: t("Invalid or missing amount"),
        rawData,
      });
      continue;
    }

    const currency = mapping.currencyColumn ? row[mapping.currencyColumn] || undefined : undefined;
    transactions.push({
      date,
      description,
      amount,
      currency,
      ...(counterparty && purpose && purpose !== counterparty ? { remittance: purpose } : {}),
      rawText: rawData,
    });
  }

  return {
    transactions,
    errors,
    detectedMapping: mapping,
    rawHeaders: headers,
    sampleRows,
    delimiter,
  };
}

/** Parses an uploaded statement file, whatever its encoding. */
export async function parseCSV(file: File, options: ParseOptions = {}): Promise<ParsedDocument> {
  const { text, encoding } = decodeBytes(new Uint8Array(await file.arrayBuffer()));
  return { ...parseCSVText(text, options), encoding };
}

export function canParseCSV(file: File): boolean {
  const name = file.name.toLowerCase();
  return (
    file.type === "text/csv" ||
    file.type === "application/vnd.ms-excel" ||
    file.type === "text/plain" ||
    name.endsWith(".csv") ||
    name.endsWith(".txt")
  );
}
