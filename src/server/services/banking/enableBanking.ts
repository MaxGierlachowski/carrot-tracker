/**
 * Client for the Enable Banking API, the PSD2 aggregator behind bank sync.
 *
 * Enable Banking is free for a "restricted" production application that reads
 * only the developer's own linked accounts, which is exactly a self-hosted
 * personal finance app. Every request carries a short-lived RS256 JWT signed
 * with the application's private key; there is no shared secret to leak.
 *
 * Docs: https://enablebanking.com/docs/api/reference/
 */
import { createPrivateKey, createSign, type KeyObject } from "node:crypto";

import { env } from "../../env";

export class EnableBankingError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "EnableBankingError";
  }

  /** The bank does not hand out bookings that far back. */
  get isPeriodUnavailable(): boolean {
    return this.code === "WRONG_TRANSACTIONS_PERIOD";
  }

  /** The consent behind the session has lapsed or was revoked at the bank. */
  get isSessionGone(): boolean {
    return (
      this.status === 401 ||
      this.status === 404 ||
      ["EXPIRED_SESSION", "CLOSED_SESSION", "REVOKED_SESSION", "SESSION_DOES_NOT_EXIST"].includes(
        this.code ?? "",
      )
    );
  }
}

export function isBankingConfigured(): boolean {
  return Boolean(env.ENABLE_BANKING_APP_ID && env.ENABLE_BANKING_PRIVATE_KEY);
}

/** Accepts the PEM as-is, with `\n` escapes (one-line env vars), or base64. */
export function decodePrivateKey(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.includes("-----BEGIN")) return trimmed.replace(/\\n/g, "\n");
  return Buffer.from(trimmed, "base64").toString("utf8");
}

let key: KeyObject | null = null;
let cachedJwt: { token: string; expires: number } | null = null;

const b64url = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** Valid for an hour (the API allows up to 24), reused for 50 minutes. */
function jwt(): string {
  const now = Math.floor(Date.now() / 1000);
  if (cachedJwt && cachedJwt.expires > now) return cachedJwt.token;
  if (!env.ENABLE_BANKING_APP_ID || !env.ENABLE_BANKING_PRIVATE_KEY) {
    throw new EnableBankingError(
      503,
      "Bank sync is not configured on this server",
      "not_configured",
    );
  }

  key ??= createPrivateKey(decodePrivateKey(env.ENABLE_BANKING_PRIVATE_KEY));
  const header = b64url({ typ: "JWT", alg: "RS256", kid: env.ENABLE_BANKING_APP_ID });
  const payload = b64url({
    iss: "enablebanking.com",
    aud: "api.enablebanking.com",
    iat: now,
    exp: now + 3600,
  });
  const signature = createSign("RSA-SHA256").update(`${header}.${payload}`).sign(key, "base64url");
  const token = `${header}.${payload}.${signature}`;
  cachedJwt = { token, expires: now + 3000 };
  return token;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${env.ENABLE_BANKING_API_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${jwt()}`,
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    if (err instanceof EnableBankingError) throw err;
    throw new EnableBankingError(502, "Could not reach Enable Banking", "unreachable");
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const err = (data ?? {}) as { message?: string; error?: string; code?: string };
    throw new EnableBankingError(
      res.status,
      err.message ?? `Enable Banking answered ${res.status}`,
      err.error ?? err.code,
    );
  }
  return data as T;
}

// ------------------------------------------------------------------ types

export interface Aspsp {
  name: string;
  country: string;
  logo?: string;
  bic?: string;
  psu_types?: string[];
  /** Seconds. */
  maximum_consent_validity?: number;
  beta?: boolean;
}

export interface EbAccount {
  uid: string;
  account_id?: { iban?: string; other?: { identification?: string } };
  name?: string;
  details?: string;
  product?: string;
  usage?: string;
  cash_account_type?: string;
  currency?: string;
}

export interface EbBalance {
  name?: string;
  balance_amount: { amount: string; currency: string };
  balance_type?: string;
  last_change_date_time?: string | null;
  reference_date?: string | null;
}

export interface EbSession {
  session_id: string;
  accounts: EbAccount[];
  aspsp: { name: string; country: string };
  access: { valid_until: string };
}

export interface EbParty {
  name?: string;
}

export interface EbTransaction {
  entry_reference?: string | null;
  transaction_id?: string | null;
  transaction_amount: { amount: string; currency: string };
  credit_debit_indicator: "CRDT" | "DBIT";
  status?: string;
  booking_date?: string | null;
  value_date?: string | null;
  transaction_date?: string | null;
  creditor?: EbParty | null;
  debtor?: EbParty | null;
  creditor_account?: { iban?: string } | null;
  debtor_account?: { iban?: string } | null;
  remittance_information?: string[] | null;
  /** ISO 20022 family and sub-family, e.g. N26 sends MCRD / DAJT. */
  bank_transaction_code?: { description?: string; code?: string; sub_code?: string } | null;
  reference_number?: string | null;
  note?: string | null;
}

// -------------------------------------------------------------- endpoints

const aspspCache = new Map<string, { at: number; list: Aspsp[] }>();
const ASPSP_TTL_MS = 24 * 60 * 60 * 1000;

/** The banks Enable Banking supports in a country, for personal accounts. */
export async function listAspsps(country: string): Promise<Aspsp[]> {
  const hit = aspspCache.get(country);
  if (hit && Date.now() - hit.at < ASPSP_TTL_MS) return hit.list;
  const { aspsps } = await call<{ aspsps: Aspsp[] }>(
    "GET",
    `/aspsps?country=${encodeURIComponent(country)}&psu_type=personal`,
  );
  aspspCache.set(country, { at: Date.now(), list: aspsps });
  return aspsps;
}

/** Starts consent: returns the bank's login URL to send the user to. */
export async function startAuthorization(input: {
  aspsp: { name: string; country: string };
  state: string;
  redirectUrl: string;
  validUntil: Date;
}): Promise<{ url: string; authorization_id: string }> {
  return call("POST", "/auth", {
    access: { valid_until: input.validUntil.toISOString() },
    aspsp: input.aspsp,
    state: input.state,
    redirect_url: input.redirectUrl,
    psu_type: "personal",
  });
}

/** Exchanges the code the bank redirected back with for a session. */
export async function createSession(code: string): Promise<EbSession> {
  return call("POST", "/sessions", { code });
}

export async function deleteSession(sessionId: string): Promise<void> {
  await call("DELETE", `/sessions/${encodeURIComponent(sessionId)}`);
}

/** One page of an account's transactions in a date range (inclusive). */
/** The bank's current description of one account (product, details, ...). */
export async function getAccountDetails(accountUid: string): Promise<EbAccount> {
  return call("GET", `/accounts/${encodeURIComponent(accountUid)}/details`);
}

export async function getBalances(accountUid: string): Promise<EbBalance[]> {
  const res = await call<{ balances?: EbBalance[] }>(
    "GET",
    `/accounts/${encodeURIComponent(accountUid)}/balances`,
  );
  return res.balances ?? [];
}

/**
 * `default` fails with WRONG_TRANSACTIONS_PERIOD when the bank will not go
 * back to `date_from`; `longest` instead returns from the earliest booking the
 * bank still hands out (often 90 days once the login at the bank is over an
 * hour old) and ignores `date_to`.
 */
export type TransactionsStrategy = "default" | "longest";

export async function getTransactionsPage(
  accountUid: string,
  query: {
    dateFrom: string;
    dateTo?: string;
    continuationKey?: string;
    strategy?: TransactionsStrategy;
  },
): Promise<{ transactions: EbTransaction[]; continuation_key?: string | null }> {
  const params = new URLSearchParams({ date_from: query.dateFrom });
  if (query.dateTo) params.set("date_to", query.dateTo);
  if (query.continuationKey) params.set("continuation_key", query.continuationKey);
  if (query.strategy && query.strategy !== "default") params.set("strategy", query.strategy);
  return call("GET", `/accounts/${encodeURIComponent(accountUid)}/transactions?${params}`);
}

/** Every transaction in the range, following continuation keys. */
const MAX_PAGES = 1000;

export async function getAllTransactions(
  accountUid: string,
  dateFrom: string,
  dateTo?: string,
  strategy: TransactionsStrategy = "default",
): Promise<EbTransaction[]> {
  const out: EbTransaction[] = [];
  let continuationKey: string | undefined;
  // A guard against a misbehaving bank that never stops paging. Years of
  // history can take hundreds of pages, and stopping early must fail loudly:
  // a partial read would look complete and the rest would never be fetched.
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await getTransactionsPage(accountUid, {
      dateFrom,
      dateTo,
      continuationKey,
      strategy,
    });
    out.push(...(res.transactions ?? []));
    if (!res.continuation_key) return out;
    continuationKey = res.continuation_key;
  }
  throw new Error(
    `The bank returned more than ${MAX_PAGES} pages of transactions since ${dateFrom}. ` +
      "Choose a later start date.",
  );
}
