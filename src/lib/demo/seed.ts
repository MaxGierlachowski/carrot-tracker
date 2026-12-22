/**
 * The made-up household the demo starts with, dated relative to today. Shops,
 * people and the bank are invented.
 */
import { defaultCategories } from "@/lib/categories";
import { shiftDays } from "@/lib/dates";
import { toDateString } from "@/lib/format";
import { getLanguage, t } from "@/lib/i18n";
import type { Dismissal } from "@/lib/recurring/detect";
import type { TransferLink } from "@/lib/transferPairs";
import type {
  Account,
  ApiToken,
  BankConnection,
  Budget,
  BudgetItem,
  Category,
  CategoryRule,
  Id,
  Invitation,
  RecurringTemplate,
  SupportMessage,
  TrackerMember,
  TrackerSettings,
  Transaction,
  TransactionType,
  Trip,
} from "@/shared/types";

import { DEMO_TRACKER_ID, demoUser } from "./session";

/** Everything the demo knows. Plain JSON, so the web can keep it across pages. */
export interface DemoState {
  nextId: number;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  series: RecurringTemplate[];
  dismissed: Dismissal[];
  transferLinks: TransferLink[];
  trips: Trip[];
  budgets: Budget[];
  budgetItems: BudgetItem[];
  rules: CategoryRule[];
  settings: TrackerSettings;
  tokens: ApiToken[];
  bank: BankConnection[];
  members: TrackerMember[];
  invitations: Invitation[];
  support: SupportMessage[];
}

export const today = () => toDateString(new Date());

/** Ids look like the server's: 15 lowercase letters and digits. */
export const newId = (state: Pick<DemoState, "nextId">): Id =>
  `demo${String(state.nextId++).padStart(11, "0")}`;

/** Fills in what a new booking does not say. */
export function newTransaction(
  state: Pick<DemoState, "nextId">,
  data: Pick<Transaction, "type" | "description" | "amount" | "category" | "date"> &
    Partial<Transaction>,
): Transaction {
  const now = new Date().toISOString();
  return {
    id: newId(state),
    categorySource: "manual",
    categoryStatus: "confirmed",
    reconciled: false,
    accountId: null,
    accountName: null,
    recurringId: null,
    merchant: null,
    remittance: null,
    surpriseUntil: null,
    isHidden: false,
    isMine: true,
    created: now,
    updated: now,
    ...data,
  };
}

export function newSeries(
  state: Pick<DemoState, "nextId">,
  data: Pick<
    RecurringTemplate,
    "type" | "description" | "amount" | "category" | "frequency" | "startDate"
  > &
    Partial<RecurringTemplate>,
): RecurringTemplate {
  return {
    id: newId(state),
    endDate: null,
    excludedDates: [],
    accountId: null,
    interval: 1,
    anchorDay: null,
    weekendRoll: "none",
    toleranceDays: null,
    amountTolerance: null,
    generateFrom: null,
    aliases: [],
    ...data,
  };
}

/** The `day`th of the month `back` months ago. */
function monthDay(back: number, day: number): string {
  const now = new Date();
  return toDateString(new Date(now.getFullYear(), now.getMonth() - back, day));
}

/** The same numbers on every start, so screenshots are repeatable. */
function randomizer() {
  let seed = 42;
  return () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
}

/** How much history the demo has. */
const HISTORY_DAYS = 180;

export function createDemoState(): DemoState {
  const text = (en: string, de: string) => (getLanguage() === "de" ? de : en);
  const ids = { nextId: 1 };
  const now = today();
  const day = (offset: number) => shiftDays(now, offset);

  const account = (name: string, iban: string | null): Account => ({ id: newId(ids), name, iban });
  const main = account(text("Checking account", "Girokonto"), "DE02120300000000202051");
  const savings = account(text("Savings", "Sparkonto"), "DE02500105170137075030");
  const card = account(text("Credit card", "Kreditkarte"), null);

  const categories = (["expense", "income"] as const).flatMap((type) =>
    defaultCategories(type).map((c): Category => ({ id: newId(ids), type, ...c })),
  );

  const transactions: Transaction[] = [];
  const book = (
    type: TransactionType,
    description: string,
    amount: number,
    category: string,
    date: string,
    more: Partial<Transaction> = {},
  ) => {
    const created = `${date}T10:00:00.000Z`;
    const tx = newTransaction(ids, {
      type,
      description,
      amount,
      category,
      date,
      accountId: main.id,
      reconciled: true,
      synced: true,
      created,
      updated: created,
      ...more,
    });
    transactions.push(tx);
    return tx.id;
  };
  const spend = (
    description: string,
    amount: number,
    category: string,
    offset: number,
    more?: Partial<Transaction>,
  ) => book("expense", description, amount, category, day(offset), more);

  // ------------------------------------------------------------ everyday life
  const everyday: [string, string, number, number][] = [
    [text("Corner Market", "Markt am Eck"), "food", 18, 74],
    [text("Green Basket Organic", "Biokorb Naturkost"), "food", 12, 58],
    [text("Daily Discount", "Tagespreis Discount"), "food", 9, 46],
    [text("Golden Crust Bakery", "Backhaus Goldkruste"), "food", 3, 12],
    [text("Riverside Café", "Café am Fluss"), "food", 6, 18],
    [text("Noodle House", "Nudelhaus"), "food", 19, 42],
    [text("Fresh Drugstore", "Drogerie Frisch"), "health", 6, 32],
    [text("Old Town Pharmacy", "Altstadt Apotheke"), "health", 8, 36],
    [text("Highway Fuel", "Tankhof Nord"), "transport", 45, 78],
    [text("City Transit", "Stadtverkehr"), "transport", 4, 12],
    [text("Cover to Cover Books", "Buchladen Seitenweise"), "shopping", 12, 35],
    [text("Roxy Cinema", "Roxy Kino"), "entertainment", 11, 28],
  ];
  const random = randomizer();
  for (let offset = -HISTORY_DAYS; offset < 0; offset++) {
    // About two bookings every three days.
    if (random() < 0.35) continue;
    const [description, category, min, max] = everyday[Math.floor(random() * everyday.length)]!;
    const amount = Math.round((min + random() * (max - min)) * 100) / 100;
    spend(description, amount, category, offset, {
      accountId: random() < 0.75 ? main.id : card.id,
    });
  }

  // One today, so a new month does not start empty.
  spend(text("Golden Crust Bakery", "Backhaus Goldkruste"), 6.4, "food", 0);
  spend(text("Sneaker Corner", "Turnschuh Ecke"), 89.95, "shopping", -24, { accountId: card.id });
  const refund = text("Tax refund", "Steuererstattung");
  book("income", refund, 412.37, "refund", day(-27));
  book("income", text("Web design invoice", "Rechnung Webdesign"), 850, "freelance", day(-12));

  // Looks recurring, is no series yet: the app suggests these.
  const lastPaid = (dom: number) => (monthDay(0, dom) <= now ? 0 : 1);
  for (const back of [0, 1, 2]) {
    const audio = text("Audiobook Club", "Hörbuch Club");
    const audioDate = monthDay(back + lastPaid(8), 8);
    const gymDate = monthDay(back + lastPaid(2), 2);
    book("expense", audio, 9.95, "entertainment", audioDate, { accountId: card.id });
    book("expense", text("Boulder Gym", "Boulderhalle"), 49, "health", gymDate);
  }

  // Money moved between own accounts, which counts in no total.
  const transfer = text("Transfer to savings", "Übertrag Sparkonto");
  for (const offset of [-73, -43, -13]) {
    book("expense", transfer, 600, "other", day(offset));
    book("income", transfer, 600, "other", day(offset), { accountId: savings.id });
  }

  // Categories the AI was unsure about, for the review banner.
  const unsure = { categorySource: "ai", categoryStatus: "review" } as const;
  spend(text("Card payment 4711", "Kartenzahlung 4711"), 9.5, "other", -6, unsure);
  spend(text("Maker Fair", "Kreativmarkt"), 34, "shopping", -5, unsure);
  spend(text("Bluebird Studio", "Studio Blaumeise"), 27.5, "other", -9, unsure);

  // ------------------------------------------------------------------- series
  const monthly = (
    type: TransactionType,
    description: string,
    amount: number,
    category: string,
    dom: number,
    more: Partial<RecurringTemplate> = {},
  ) =>
    newSeries(ids, {
      type,
      description,
      amount,
      category,
      frequency: "monthly",
      startDate: monthDay(6, dom),
      anchorDay: dom,
      accountId: main.id,
      ...more,
    });
  const series = [
    monthly("income", text("Salary Example Ltd", "Gehalt Muster GmbH"), 3950, "salary", 1),
    monthly("expense", text("Rent", "Miete"), 960, "bills", 1),
    monthly("expense", text("Electricity", "Strom"), 84, "bills", 5),
    monthly("expense", text("Mobile plan", "Handyvertrag"), 24.99, "bills", 20),
    monthly("expense", text("Movie streaming", "Filmstreaming"), 15.99, "entertainment", 13),
    monthly("expense", text("Music streaming", "Musikstreaming"), 17.99, "entertainment", 16),
    monthly("expense", text("Fitness studio", "Fitnessstudio"), 29.9, "health", 3),
    monthly("expense", text("Liability insurance", "Haftpflicht"), 64.8, "bills", 15, {
      interval: 3,
    }),
  ];

  // -------------------------------------------------------------------- trips
  const trip = (
    title: string,
    description: string,
    from: number,
    to: number,
    transactionIds: Id[],
  ): Trip => ({
    id: newId(ids),
    title,
    description,
    coverPhotoUrl: null,
    startDate: day(from),
    endDate: day(to),
    transactionIds,
  });
  const trips = [
    trip(
      text("Berlin weekend", "Wochenende in Berlin"),
      text("Museums and good food", "Museen und gutes Essen"),
      -3,
      1,
      [
        spend(text("Train to Berlin", "Zug nach Berlin"), 79.9, "transport", -3),
        spend(text("Hotel by the Spree", "Hotel an der Spree"), 238, "other", -3),
        spend(text("Museum tickets", "Museumskarten"), 36, "entertainment", -2),
        spend(text("Curry stand", "Currywurstbude"), 14.8, "food", -1),
        book("income", text("Alex, train ticket", "Alex, Zugticket"), 39.95, "refund", day(-1)),
      ],
    ),
    trip(
      text("Hamburg harbour", "Hamburg Hafen"),
      text("Long weekend by the water", "Langes Wochenende am Wasser"),
      -48,
      -45,
      [
        spend(text("Bus to Hamburg", "Bus nach Hamburg"), 39.99, "transport", -48),
        spend(text("Harbour hotel", "Hafenhotel"), 312, "other", -48),
        spend(text("Harbour boat tour", "Hafenrundfahrt"), 36, "entertainment", -46),
      ],
    ),
    trip(
      text("Hiking in the Alps", "Wandern in den Alpen"),
      text("A week with friends", "Eine Woche mit Freunden"),
      58,
      65,
      [],
    ),
  ];

  // ------------------------------------------------------------------ budgets
  const budget = (
    data: Pick<Budget, "title" | "emoji" | "amount" | "period"> & Partial<Budget>,
  ) => ({
    id: newId(ids),
    startDate: null,
    endDate: null,
    categories: [],
    transactionIds: [],
    excludedIds: [],
    askOnMatch: true,
    notifyEach: false,
    warnAt: 80,
    itemsEnabled: false,
    amounts: {},
    ...data,
  });
  const homeStore = text("Maple Home Store", "Ahorn Möbelhaus");
  const lamp = spend(homeStore, 79, "shopping", -11);
  const shelf = spend(homeStore, 149, "shopping", -8, { accountId: card.id });
  const livingRoom = budget({
    title: text("New living room", "Neues Wohnzimmer"),
    emoji: "🛋️",
    amount: 900,
    period: "range",
    startDate: day(-20),
    endDate: day(25),
    transactionIds: [lamp, shelf],
    itemsEnabled: true,
  });
  const budgets = [
    budget({
      title: text("Groceries and eating out", "Einkauf und Essen gehen"),
      emoji: "🛒",
      amount: 600,
      period: "monthly",
      categories: ["food"],
    }),
    livingRoom,
  ];
  const item = (title: string, plannedAmount: number, more: Partial<BudgetItem> = {}) => ({
    id: newId(ids),
    budgetId: livingRoom.id,
    title,
    note: null,
    plannedAmount,
    done: false,
    transactionIds: [],
    surpriseUntil: null,
    isHidden: false,
    isMine: true,
    ...more,
  });
  const budgetItems = [
    item(text("Floor lamp", "Stehlampe"), 80, { done: true, transactionIds: [lamp] }),
    item(text("Bookshelf", "Bücherregal"), 150, { done: true, transactionIds: [shelf] }),
    item(text("Rug", "Teppich"), 220, { note: text("2 by 3 metres", "2 mal 3 Meter") }),
    item(text("Armchair", "Sessel"), 350),
  ];

  // ----------------------------------------------------------------- the rest
  const syncedAt = `${day(-1)}T06:12:00.000Z`;
  const connectionId = newId(ids);
  const bankAccount = (linked: Account, balance: number) => ({
    id: newId(ids),
    connectionId,
    name: linked.name,
    bankName: linked.name,
    customName: null,
    details: null,
    iban: linked.iban,
    currency: "EUR",
    balance,
    balanceAt: syncedAt,
    accountId: linked.id,
    syncEnabled: true,
    syncFrom: day(-HISTORY_DAYS),
    lastBookingDate: day(-1),
    lastSynced: syncedAt,
    lastError: null,
  });

  return {
    accounts: [main, savings, card],
    categories,
    transactions,
    series,
    dismissed: [],
    transferLinks: [],
    trips,
    budgets,
    budgetItems,
    rules: [],
    settings: {
      aiEnabled: true,
      aiProvider: "auto",
      aiModel: null,
      aiCustomPrompt: null,
      aiBaseUrl: null,
      hasApiKey: false,
      apiKeyHint: null,
      jevModel: null,
      hasJevKey: false,
      jevKeyHint: null,
    },
    tokens: [],
    bank: [
      {
        id: connectionId,
        bankName: text("Example Bank", "Beispielbank"),
        country: "DE",
        status: "active",
        validUntil: `${day(74)}T00:00:00.000Z`,
        lastSynced: syncedAt,
        lastError: null,
        userId: demoUser.id,
        accounts: [bankAccount(main, 4218.37), bankAccount(savings, 11250)],
      },
    ],
    members: [
      {
        userId: demoUser.id,
        email: demoUser.email,
        name: demoUser.name,
        role: "owner",
        joined: day(-HISTORY_DAYS),
      },
      {
        userId: newId(ids),
        email: "alex@example.com",
        name: "Alex",
        role: "member",
        joined: day(-90),
      },
    ],
    invitations: [
      {
        id: newId(ids),
        trackerId: DEMO_TRACKER_ID,
        trackerName: t("My Tracker"),
        invitedEmail: "sam@example.com",
        status: "pending",
        expiresAt: `${day(6)}T00:00:00.000Z`,
        lastSentAt: `${day(-1)}T10:00:00.000Z`,
      },
    ],
    support: [],
    // Last: everything above took its ids from here.
    nextId: ids.nextId,
  };
}
