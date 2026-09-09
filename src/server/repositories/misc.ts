/**
 * The smaller collections: transfer links, trips, invitations, the AI
 * categorization log and per-tracker settings.
 *
 * Grouped in one module because each is a handful of functions over a single
 * collection with no logic worth separating.
 */
import type PocketBase from "pocketbase";

import type {
  DateString,
  Id,
  Invitation,
  InvitationStatus,
  TrackerSettings,
  Trip,
} from "@/shared/types";

import { and, f, inList } from "../db/filter";

// ------------------------------------------------------------ transfer links

export interface TransferLink {
  id: Id;
  expenseId: Id;
  incomeId: Id;
  confidence: number;
  matchedBy: "auto" | "manual";
  status: "active" | "unlinked";
}

interface TransferLinkRecord {
  id: string;
  tracker: string;
  expense: string;
  income: string;
  confidence: number;
  matched_by: "auto" | "manual";
  status: "active" | "unlinked";
}

const toLink = (r: TransferLinkRecord): TransferLink => ({
  id: r.id,
  expenseId: r.expense,
  incomeId: r.income,
  confidence: r.confidence,
  matchedBy: r.matched_by,
  status: r.status,
});

export const transferLinks = {
  async listForTracker(pb: PocketBase, trackerId: Id): Promise<TransferLink[]> {
    const rows = await pb.collection("transfer_links").getFullList<TransferLinkRecord>({
      filter: f("tracker = {:tracker}", { tracker: trackerId }),
      batch: 500,
    });
    return rows.map(toLink);
  },

  async getById(pb: PocketBase, id: Id): Promise<TransferLink | null> {
    try {
      return toLink(await pb.collection("transfer_links").getOne<TransferLinkRecord>(id));
    } catch {
      return null;
    }
  },

  async create(
    pb: PocketBase,
    data: {
      trackerId: Id;
      userId: Id;
      expenseId: Id;
      incomeId: Id;
      confidence: number;
      matchedBy: "auto" | "manual";
    },
  ): Promise<TransferLink> {
    const rec = await pb.collection("transfer_links").create<TransferLinkRecord>({
      tracker: data.trackerId,
      user: data.userId,
      expense: data.expenseId,
      income: data.incomeId,
      confidence: Math.round(data.confidence),
      matched_by: data.matchedBy,
      status: "active",
    });
    return toLink(rec);
  },

  /** Unlinking is a soft delete: the pair stays recorded so auto-detection
   *  does not immediately re-suggest the match the user just rejected. */
  async unlink(pb: PocketBase, id: Id): Promise<void> {
    await pb.collection("transfer_links").update(id, { status: "unlinked" });
  },
};

// -------------------------------------------------------------------- trips

interface TripRecord {
  id: string;
  user: string;
  tracker: string;
  title: string;
  description: string;
  cover_photo_url: string;
  start_date: string;
  end_date: string;
  transactions: string[];
}

const toTrip = (r: TripRecord): Trip => ({
  id: r.id,
  title: r.title,
  description: r.description || null,
  coverPhotoUrl: r.cover_photo_url || null,
  startDate: r.start_date || null,
  endDate: r.end_date || null,
  transactionIds: r.transactions ?? [],
});

export interface TripInput {
  title: string;
  description?: string | null;
  coverPhotoUrl?: string | null;
  startDate?: DateString | null;
  endDate?: DateString | null;
}

function tripRecord(data: Partial<TripInput>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (data.title !== undefined) out.title = data.title.trim();
  if (data.description !== undefined) out.description = data.description ?? "";
  if (data.coverPhotoUrl !== undefined) out.cover_photo_url = data.coverPhotoUrl ?? "";
  if (data.startDate !== undefined) out.start_date = data.startDate ?? "";
  if (data.endDate !== undefined) out.end_date = data.endDate ?? "";
  return out;
}

export const trips = {
  async listForUser(pb: PocketBase, userId: Id, trackerId: Id): Promise<Trip[]> {
    const rows = await pb.collection("trips").getFullList<TripRecord>({
      filter: and(
        f("user = {:user}", { user: userId }),
        f("tracker = {:tracker}", { tracker: trackerId }),
      ),
      sort: "-created",
    });
    return rows.map(toTrip);
  },

  async getById(pb: PocketBase, id: Id): Promise<Trip | null> {
    try {
      return toTrip(await pb.collection("trips").getOne<TripRecord>(id));
    } catch {
      return null;
    }
  },

  async create(pb: PocketBase, userId: Id, trackerId: Id, data: TripInput): Promise<Trip> {
    const rec = await pb.collection("trips").create<TripRecord>({
      user: userId,
      tracker: trackerId,
      ...tripRecord(data),
    });
    return toTrip(rec);
  },

  async update(pb: PocketBase, id: Id, data: Partial<TripInput>): Promise<Trip> {
    return toTrip(await pb.collection("trips").update<TripRecord>(id, tripRecord(data)));
  },

  async remove(pb: PocketBase, id: Id): Promise<void> {
    await pb.collection("trips").delete(id);
  },

  /** `transactions+` appends without duplicating; `-` removes. Replaces the
   *  old join table with its unique-triple constraint. */
  async linkTransactions(pb: PocketBase, id: Id, transactionIds: Id[]): Promise<Trip> {
    const rec = await pb
      .collection("trips")
      .update<TripRecord>(id, { "transactions+": transactionIds });
    return toTrip(rec);
  },

  async unlinkTransactions(pb: PocketBase, id: Id, transactionIds: Id[]): Promise<Trip> {
    const rec = await pb
      .collection("trips")
      .update<TripRecord>(id, { "transactions-": transactionIds });
    return toTrip(rec);
  },
};

// --------------------------------------------------------------- invitations

interface InvitationRecord {
  id: string;
  tracker: string;
  invited_email: string;
  invited_by: string;
  token: string;
  expires_at: string;
  status: InvitationStatus;
  accepted_at: string;
  expand?: { tracker?: { id: string; name: string } };
}

const toInvitation = (r: InvitationRecord): Invitation => ({
  id: r.id,
  trackerId: r.tracker,
  trackerName: r.expand?.tracker?.name ?? "",
  invitedEmail: r.invited_email,
  status: r.status,
  expiresAt: r.expires_at,
});

/** Invitations expire seven days after they are sent. */
const EXPIRY_DAYS = 7;

export const invitations = {
  async listForEmail(pb: PocketBase, email: string): Promise<Invitation[]> {
    const rows = await pb.collection("tracker_invitations").getFullList<InvitationRecord>({
      filter: and(
        f("invited_email = {:email}", { email }),
        f("status = {:status}", { status: "pending" }),
      ),
      expand: "tracker",
      sort: "-created",
    });
    return rows.map(toInvitation);
  },

  async listForTracker(pb: PocketBase, trackerId: Id): Promise<Invitation[]> {
    const rows = await pb.collection("tracker_invitations").getFullList<InvitationRecord>({
      filter: and(
        f("tracker = {:tracker}", { tracker: trackerId }),
        f("status = {:status}", { status: "pending" }),
      ),
      expand: "tracker",
      sort: "-created",
    });
    return rows.map(toInvitation);
  },

  async getById(pb: PocketBase, id: Id): Promise<(Invitation & { token: string }) | null> {
    try {
      const rec = await pb
        .collection("tracker_invitations")
        .getOne<InvitationRecord>(id, { expand: "tracker" });
      return { ...toInvitation(rec), token: rec.token };
    } catch {
      return null;
    }
  },

  /** Looked up by the emailed link, before the recipient is known to be signed
   *  in, so this runs on the superuser client. */
  async findByToken(
    adminPb: PocketBase,
    token: string,
  ): Promise<(Invitation & { token: string }) | null> {
    try {
      const rec = await adminPb
        .collection("tracker_invitations")
        .getFirstListItem<InvitationRecord>(f("token = {:token}", { token }), {
          expand: "tracker",
        });
      return { ...toInvitation(rec), token: rec.token };
    } catch {
      return null;
    }
  },

  async create(
    pb: PocketBase,
    data: { trackerId: Id; email: string; invitedBy: Id },
  ): Promise<Invitation & { token: string }> {
    const expires = new Date();
    expires.setDate(expires.getDate() + EXPIRY_DAYS);
    const rec = await pb.collection("tracker_invitations").create<InvitationRecord>(
      {
        tracker: data.trackerId,
        invited_email: data.email.toLowerCase(),
        invited_by: data.invitedBy,
        expires_at: expires.toISOString(),
        status: "pending",
      },
      { expand: "tracker" },
    );
    return { ...toInvitation(rec), token: rec.token };
  },

  async setStatus(pb: PocketBase, id: Id, status: InvitationStatus): Promise<void> {
    await pb.collection("tracker_invitations").update(id, {
      status,
      ...(status === "accepted" ? { accepted_at: new Date().toISOString() } : {}),
    });
  },

  async remove(pb: PocketBase, id: Id): Promise<void> {
    await pb.collection("tracker_invitations").delete(id);
  },

  isExpired(invitation: { expiresAt: string }): boolean {
    return new Date(invitation.expiresAt).getTime() < Date.now();
  },
};

// -------------------------------------------------------- categorization log

export interface CategorizationEntry {
  transactionId: Id;
  aiCategory: string;
  aiConfidence: number | null;
  aiReason: string | null;
  aiMerchantSuggestion: string | null;
  aiModel: string | null;
  userCorrectedCategory: string | null;
  created: string;
}

interface CategorizationRecord {
  id: string;
  tracker: string;
  transaction: string;
  ai_category: string;
  ai_confidence: number;
  ai_reason: string;
  ai_merchant_suggestion: string;
  ai_model: string;
  user_corrected_category: string;
  created: string;
}

const toEntry = (r: CategorizationRecord): CategorizationEntry => ({
  transactionId: r.transaction,
  aiCategory: r.ai_category,
  aiConfidence: typeof r.ai_confidence === "number" ? r.ai_confidence : null,
  aiReason: r.ai_reason || null,
  aiMerchantSuggestion: r.ai_merchant_suggestion || null,
  aiModel: r.ai_model || null,
  userCorrectedCategory: r.user_corrected_category || null,
  created: r.created,
});

export const categorizationLog = {
  async listForTracker(
    pb: PocketBase,
    trackerId: Id,
    opts: { since?: string } = {},
  ): Promise<CategorizationEntry[]> {
    const rows = await pb.collection("categorization_log").getFullList<CategorizationRecord>({
      filter: and(
        f("tracker = {:tracker}", { tracker: trackerId }),
        opts.since ? f("created >= {:since}", { since: opts.since }) : null,
      ),
      sort: "-created",
      batch: 500,
    });
    return rows.map(toEntry);
  },

  async listForTransactions(
    pb: PocketBase,
    transactionIds: readonly Id[],
  ): Promise<Map<Id, CategorizationEntry>> {
    const out = new Map<Id, CategorizationEntry>();
    if (!transactionIds.length) return out;
    const rows = await pb.collection("categorization_log").getFullList<CategorizationRecord>({
      filter: inList("transaction", transactionIds),
      batch: 500,
    });
    for (const r of rows) out.set(r.transaction, toEntry(r));
    return out;
  },

  /** First write wins: an existing entry keeps the AI's original prediction so
   *  accuracy statistics are not overwritten by a later re-run. */
  async record(
    adminPb: PocketBase,
    trackerId: Id,
    userId: Id,
    entry: Omit<CategorizationEntry, "created">,
  ): Promise<void> {
    const existing = await this.findByTransaction(adminPb, entry.transactionId);
    if (existing) return;
    await adminPb.collection("categorization_log").create({
      tracker: trackerId,
      transaction: entry.transactionId,
      user: userId,
      ai_category: entry.aiCategory,
      ai_confidence: entry.aiConfidence ?? 0,
      ai_reason: entry.aiReason ?? "",
      ai_merchant_suggestion: entry.aiMerchantSuggestion ?? "",
      ai_model: entry.aiModel ?? "",
      user_corrected_category: entry.userCorrectedCategory ?? "",
    });
  },

  async findByTransaction(
    adminPb: PocketBase,
    transactionId: Id,
  ): Promise<(CategorizationEntry & { id: Id }) | null> {
    try {
      const rec = await adminPb
        .collection("categorization_log")
        .getFirstListItem<CategorizationRecord>(
          f("transaction = {:transaction}", { transaction: transactionId }),
        );
      return { ...toEntry(rec), id: rec.id };
    } catch {
      return null;
    }
  },

  /** Records that the user overrode the AI, which is what feeds accuracy. */
  async recordCorrection(
    adminPb: PocketBase,
    transactionId: Id,
    correctedCategory: string,
  ): Promise<void> {
    const existing = await this.findByTransaction(adminPb, transactionId);
    if (!existing) return;
    await adminPb
      .collection("categorization_log")
      .update(existing.id, { user_corrected_category: correctedCategory });
  },
};

// ----------------------------------------------------------- tracker settings

interface SettingsRecord {
  id: string;
  tracker: string;
  ai_enabled: boolean;
  ai_model: string;
  ai_custom_prompt: string;
  ai_base_url: string;
  ai_api_key: string;
}

export interface TrackerSettingsInput {
  aiEnabled?: boolean;
  aiModel?: string | null;
  aiCustomPrompt?: string | null;
  aiBaseUrl?: string | null;
  aiApiKey?: string;
}

const toSettings = (r: SettingsRecord): TrackerSettings => ({
  aiEnabled: Boolean(r.ai_enabled),
  aiModel: r.ai_model || null,
  aiCustomPrompt: r.ai_custom_prompt || null,
  aiBaseUrl: r.ai_base_url || null,
  hasApiKey: Boolean(r.ai_api_key),
});

/**
 * Always accessed with the superuser client: the collection is unreachable for
 * ordinary users because it stores the tracker's AI API key in clear text.
 */
export const trackerSettings = {
  async get(adminPb: PocketBase, trackerId: Id): Promise<TrackerSettings> {
    const rec = await this.raw(adminPb, trackerId);
    return rec
      ? toSettings(rec)
      : {
          aiEnabled: false,
          aiModel: null,
          aiCustomPrompt: null,
          aiBaseUrl: null,
          hasApiKey: false,
        };
  },

  /** Includes the API key. Only the AI service may call this. */
  async getSecret(
    adminPb: PocketBase,
    trackerId: Id,
  ): Promise<{ baseUrl: string | null; apiKey: string | null; model: string | null }> {
    const rec = await this.raw(adminPb, trackerId);
    return {
      baseUrl: rec?.ai_base_url || null,
      apiKey: rec?.ai_api_key || null,
      model: rec?.ai_model || null,
    };
  },

  async raw(adminPb: PocketBase, trackerId: Id): Promise<SettingsRecord | null> {
    try {
      return await adminPb
        .collection("tracker_settings")
        .getFirstListItem<SettingsRecord>(f("tracker = {:tracker}", { tracker: trackerId }));
    } catch {
      return null;
    }
  },

  async upsert(
    adminPb: PocketBase,
    trackerId: Id,
    data: TrackerSettingsInput,
  ): Promise<TrackerSettings> {
    const body: Record<string, unknown> = {};
    if (data.aiEnabled !== undefined) body.ai_enabled = data.aiEnabled;
    if (data.aiModel !== undefined) body.ai_model = data.aiModel ?? "";
    if (data.aiCustomPrompt !== undefined) body.ai_custom_prompt = data.aiCustomPrompt ?? "";
    if (data.aiBaseUrl !== undefined) body.ai_base_url = data.aiBaseUrl ?? "";
    if (data.aiApiKey !== undefined) body.ai_api_key = data.aiApiKey;

    const existing = await this.raw(adminPb, trackerId);
    const rec = existing
      ? await adminPb.collection("tracker_settings").update<SettingsRecord>(existing.id, body)
      : await adminPb
          .collection("tracker_settings")
          .create<SettingsRecord>({ tracker: trackerId, ...body });
    return toSettings(rec);
  },
};
