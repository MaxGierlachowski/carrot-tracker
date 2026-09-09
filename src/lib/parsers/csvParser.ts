import Papa from "papaparse";

import type { ColumnMapping, ParsedDocument, ParsedTransaction, ParseError } from "./types";

const DATE_PATTERNS = [
  { regex: /^\d{4}-\d{2}-\d{2}$/, parser: parseISODate }, // YYYY-MM-DD
  { regex: /^\d{2}\/\d{2}\/\d{4}$/, parser: parseUSDate }, // MM/DD/YYYY
  { regex: /^\d{2}-\d{2}-\d{4}$/, parser: parseUSDateDash }, // MM-DD-YYYY
  { regex: /^\d{2}\/\d{2}\/\d{2}$/, parser: parseShortYearDate }, // MM/DD/YY
  { regex: /^\d{2}-\d{2}-\d{2}$/, parser: parseShortYearDateDash }, // MM-DD-YY
  { regex: /^\d{2}\.\d{2}\.\d{4}$/, parser: parseEUDotDate }, // DD.MM.YYYY
  { regex: /^\d{2}\.\d{2}\.\d{2}$/, parser: parseEUDotShortYearDate }, // DD.MM.YY
];

const DATE_KEYWORDS = ["date", "transaction date", "posting date", "date posted"];
const DESCRIPTION_KEYWORDS = [
  "description",
  "transaction",
  "merchant",
  "payee",
  "details",
  "memo",
  "name",
];
const AMOUNT_KEYWORDS = ["amount", "transaction amount", "total"];
const DEBIT_KEYWORDS = ["debit", "withdrawal", "charge"];
const CREDIT_KEYWORDS = ["credit", "deposit", "payment received"];
const CURRENCY_KEYWORDS = ["currency"];

function parseISODate(value: string): Date | null {
  const date = new Date(value);
  return isNaN(date.getTime()) ? null : date;
}

function parseUSDate(value: string): Date | null {
  const [month, day, year] = value.split("/").map(Number);
  const date = new Date(year, month - 1, day);
  return isNaN(date.getTime()) ? null : date;
}

function parseUSDateDash(value: string): Date | null {
  const [month, day, year] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return isNaN(date.getTime()) ? null : date;
}

function parseShortYearDate(value: string): Date | null {
  const [month, day, yearShort] = value.split("/").map(Number);
  const year = yearShort < 50 ? 2000 + yearShort : 1900 + yearShort;
  const date = new Date(year, month - 1, day);
  return isNaN(date.getTime()) ? null : date;
}

function parseShortYearDateDash(value: string): Date | null {
  const [month, day, yearShort] = value.split("-").map(Number);
  const year = yearShort < 50 ? 2000 + yearShort : 1900 + yearShort;
  const date = new Date(year, month - 1, day);
  return isNaN(date.getTime()) ? null : date;
}

function parseEUDotDate(value: string): Date | null {
  const [day, month, year] = value.split(".").map(Number);
  const date = new Date(year, month - 1, day);
  return isNaN(date.getTime()) ? null : date;
}

function parseEUDotShortYearDate(value: string): Date | null {
  const [day, month, yearShort] = value.split(".").map(Number);
  const year = yearShort < 50 ? 2000 + yearShort : 1900 + yearShort;
  const date = new Date(year, month - 1, day);
  return isNaN(date.getTime()) ? null : date;
}

function detectDateFormat(value: string): ((value: string) => Date | null) | null {
  for (const pattern of DATE_PATTERNS) {
    if (pattern.regex.test(value.trim())) {
      return pattern.parser;
    }
  }
  return null;
}

function isDateColumn(values: string[]): boolean {
  const nonEmptyValues = values.filter((v) => v && v.trim());
  if (nonEmptyValues.length === 0) return false;

  let dateMatches = 0;
  for (const value of nonEmptyValues.slice(0, 5)) {
    if (detectDateFormat(value)) {
      dateMatches++;
    }
  }

  return dateMatches >= Math.min(3, nonEmptyValues.length * 0.5);
}

function isAmountColumn(values: string[]): boolean {
  const nonEmptyValues = values.filter((v) => v && v.trim());
  if (nonEmptyValues.length === 0) return false;

  let amountMatches = 0;
  for (const value of nonEmptyValues.slice(0, 5)) {
    const cleaned = value.replace(/[$€£,]/g, "").trim();
    const num = parseFloat(cleaned);
    if (!isNaN(num)) {
      amountMatches++;
    }
  }

  return amountMatches >= Math.min(3, nonEmptyValues.length * 0.5);
}

function isDescriptionColumn(values: string[]): boolean {
  const nonEmptyValues = values.filter((v) => v && v.trim());
  if (nonEmptyValues.length === 0) return false;

  // Description column typically has longer text
  const avgLength =
    nonEmptyValues.slice(0, 5).reduce((sum, v) => sum + v.length, 0) /
    Math.min(5, nonEmptyValues.length);

  return avgLength > 5;
}

function findColumnByKeywords(headers: string[], keywords: string[]): string | undefined {
  const lowerHeaders = headers.map((h) => h.toLowerCase().trim());

  // First try exact match
  for (let i = 0; i < lowerHeaders.length; i++) {
    for (const keyword of keywords) {
      if (lowerHeaders[i] === keyword) {
        return headers[i];
      }
    }
  }

  // Then try partial match
  for (let i = 0; i < lowerHeaders.length; i++) {
    for (const keyword of keywords) {
      if (lowerHeaders[i].includes(keyword)) {
        return headers[i];
      }
    }
  }

  return undefined;
}

function autoDetectColumnMapping(
  headers: string[],
  rows: Record<string, string>[],
): ColumnMapping | undefined {
  if (rows.length === 0) return undefined;

  // Try keyword matching first
  let dateColumn = findColumnByKeywords(headers, DATE_KEYWORDS);
  let descriptionColumn = findColumnByKeywords(headers, DESCRIPTION_KEYWORDS);
  let amountColumn = findColumnByKeywords(headers, AMOUNT_KEYWORDS);
  let debitColumn = findColumnByKeywords(headers, DEBIT_KEYWORDS);
  let creditColumn = findColumnByKeywords(headers, CREDIT_KEYWORDS);
  const currencyColumn = findColumnByKeywords(headers, CURRENCY_KEYWORDS);

  // Heuristic detection if keyword matching fails
  if (!dateColumn) {
    for (const header of headers) {
      const values = rows.map((row) => row[header]).filter(Boolean);
      if (isDateColumn(values)) {
        dateColumn = header;
        break;
      }
    }
  }

  if (!descriptionColumn) {
    for (const header of headers) {
      const values = rows.map((row) => row[header]).filter(Boolean);
      if (isDescriptionColumn(values) && header !== dateColumn) {
        descriptionColumn = header;
        break;
      }
    }
  }

  if (!amountColumn && !debitColumn) {
    for (const header of headers) {
      if (header === dateColumn || header === descriptionColumn) continue;
      const values = rows.map((row) => row[header]).filter(Boolean);
      if (isAmountColumn(values)) {
        amountColumn = header;
        break;
      }
    }
  }

  // Check for separate debit/credit columns if no amount column
  if (!amountColumn) {
    for (const header of headers) {
      if (header === dateColumn || header === descriptionColumn) continue;
      const lowerHeader = header.toLowerCase();
      if (!debitColumn && (lowerHeader.includes("debit") || lowerHeader.includes("withdrawal"))) {
        debitColumn = header;
      }
      if (!creditColumn && (lowerHeader.includes("credit") || lowerHeader.includes("deposit"))) {
        creditColumn = header;
      }
    }
  }

  if (!dateColumn || !descriptionColumn || (!amountColumn && !debitColumn)) {
    return undefined;
  }

  return {
    dateColumn,
    descriptionColumn,
    amountColumn,
    debitColumn,
    creditColumn,
    currencyColumn,
  };
}

function parseAmount(value: string): number | null {
  if (!value || !value.trim()) return null;

  // Remove currency symbols and whitespace
  let cleaned = value.replace(/[$€£\s]/g, "").trim();

  // Detect format: European (1.234,56) vs US (1,234.56)
  // European: comma is decimal separator, period is thousands
  // US: period is decimal separator, comma is thousands
  const hasCommaDecimal = /,\d{2}$/.test(cleaned); // Ends with ,XX (cents)

  if (hasCommaDecimal || (cleaned.includes(",") && !cleaned.includes("."))) {
    // European format: 1.234,56 or 1234,56
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  } else {
    // US format: 1,234.56 or 1234.56
    cleaned = cleaned.replace(/,/g, "");
  }

  const num = parseFloat(cleaned);

  if (isNaN(num)) return null;
  return num;
}

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseTransactionDate(value: string, format?: string): string | null {
  const trimmed = value.trim();

  if (format) {
    // Try the specified format first
    switch (format) {
      case "YYYY-MM-DD": {
        const date = parseISODate(trimmed);
        if (date) return formatDate(date);
        break;
      }
      case "MM/DD/YYYY": {
        const date = parseUSDate(trimmed);
        if (date) return formatDate(date);
        break;
      }
      case "DD/MM/YYYY": {
        const [day, month, year] = trimmed.split("/").map(Number);
        const d = new Date(year, month - 1, day);
        if (!isNaN(d.getTime())) return formatDate(d);
        break;
      }
    }
  }

  // Auto-detect format
  for (const pattern of DATE_PATTERNS) {
    if (pattern.regex.test(trimmed)) {
      const date = pattern.parser(trimmed);
      if (date) return formatDate(date);
    }
  }

  return null;
}

export async function parseCSV(
  file: File,
  options?: {
    dateFormat?: string;
    columnMapping?: ColumnMapping;
  },
): Promise<ParsedDocument> {
  // Read the file content as text (works in both browser and Node.js)
  const fileContent = await file.text();

  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(fileContent, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const headers = results.meta.fields || [];
        const rows = results.data;

        // Take sample rows for detection if no mapping provided
        const sampleRows = rows.slice(0, 5);

        // Auto-detect mapping if not provided
        const mapping = options?.columnMapping || autoDetectColumnMapping(headers, sampleRows);

        if (!mapping) {
          resolve({
            transactions: [],
            errors: [
              {
                row: 0,
                message: "Could not auto-detect column mapping. Please map columns manually.",
              },
            ],
            rawHeaders: headers,
            sampleRows,
          });
          return;
        }

        const transactions: ParsedTransaction[] = [];
        const errors: ParseError[] = [];

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          const rowNum = i + 2; // +2 because row 1 is header

          try {
            // Parse date
            const dateValue = row[mapping.dateColumn];
            if (!dateValue) {
              errors.push({
                row: rowNum,
                column: mapping.dateColumn,
                message: "Missing date",
                rawData: JSON.stringify(row),
              });
              continue;
            }

            const date = parseTransactionDate(dateValue, options?.dateFormat);
            if (!date) {
              errors.push({
                row: rowNum,
                column: mapping.dateColumn,
                message: `Invalid date format: ${dateValue}`,
                rawData: dateValue,
              });
              continue;
            }

            // Parse description
            const description = row[mapping.descriptionColumn]?.trim();
            if (!description) {
              errors.push({
                row: rowNum,
                column: mapping.descriptionColumn,
                message: "Missing description",
                rawData: JSON.stringify(row),
              });
              continue;
            }

            // Parse amount
            let amount: number | null = null;

            if (mapping.amountColumn) {
              const amountValue = row[mapping.amountColumn];
              amount = parseAmount(amountValue);
            } else if (mapping.debitColumn || mapping.creditColumn) {
              const debitValue = mapping.debitColumn ? row[mapping.debitColumn] : "";
              const creditValue = mapping.creditColumn ? row[mapping.creditColumn] : "";

              if (debitValue && debitValue.trim()) {
                const debit = parseAmount(debitValue);
                if (debit !== null) {
                  amount = -Math.abs(debit); // Debits are expenses (negative)
                }
              } else if (creditValue && creditValue.trim()) {
                const credit = parseAmount(creditValue);
                if (credit !== null) {
                  amount = Math.abs(credit); // Credits are positive (for now)
                }
              }
            }

            if (amount === null) {
              errors.push({
                row: rowNum,
                column: mapping.amountColumn || `${mapping.debitColumn}/${mapping.creditColumn}`,
                message: "Invalid or missing amount",
                rawData: JSON.stringify(row),
              });
              continue;
            }

            // Parse currency (optional)
            const currency = mapping.currencyColumn
              ? row[mapping.currencyColumn]?.trim()
              : undefined;

            transactions.push({
              date,
              description,
              amount,
              currency,
              rawText: JSON.stringify(row),
            });
          } catch (err) {
            errors.push({
              row: rowNum,
              message: err instanceof Error ? err.message : "Unknown error parsing row",
              rawData: JSON.stringify(row),
            });
          }
        }

        resolve({
          transactions,
          errors,
          detectedMapping: mapping,
          rawHeaders: headers,
          sampleRows,
        });
      },
      error: (error: Error) => {
        reject(error);
      },
    });
  });
}

export function canParseCSV(file: File): boolean {
  return (
    file.type === "text/csv" ||
    file.type === "application/vnd.ms-excel" ||
    file.name.toLowerCase().endsWith(".csv")
  );
}
