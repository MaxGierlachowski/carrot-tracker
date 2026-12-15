import {
  AlertCircle,
  Bot,
  Check,
  ChevronsUpDown,
  Clock,
  Crown,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Plug,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useConfirm } from "@/hooks/useConfirm";
import { api, errorMessage, withQuery } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  Invitation,
  TrackerMember,
  TrackerSettings as TrackerSettingsData,
} from "@/shared/types";

import AccuracyTrendChart from "./AccuracyTrendChart";
import BankConnectionsPanel from "./BankConnectionsPanel";
import ClaudeConnectPanel from "./ClaudeConnectPanel";
import MerchantBackfillPanel from "./MerchantBackfillPanel";

/**
 * The AI form's state. The field names deliberately match
 * `updateTrackerSettingsBody`: this form used to hold snake_case keys and send
 * them as-is, so zod stripped every one of them and the PATCH saved nothing.
 */
interface AISettings {
  aiEnabled: boolean;
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
}

/** The PATCH body. An omitted `aiApiKey` leaves the stored key unchanged. */
/** What `POST /api/ai/categorize-all` answers. */
interface RecategorizeAllResult {
  processed: number;
  updated: number;
  skipped: number;
}

interface AISettingsPatch {
  aiEnabled: boolean;
  aiBaseUrl: string | null;
  aiModel: string | null;
  aiApiKey?: string;
}

interface TrackerSettingsProps {
  trackerId: string;
  trackerName: string;
  /** The signed-in user, so their own row in the member list can be marked. */
  currentUserId: string;
  isOwner: boolean;
}

export default function TrackerSettings({
  trackerId,
  trackerName,
  currentUserId,
  isOwner,
}: TrackerSettingsProps) {
  const [activeTab, setActiveTab] = useState("general");
  const { confirm, dialogProps } = useConfirm();

  // `?tab=` opens a tab directly; `?bank=` is the result of returning from a
  // bank's consent page. Both are read once and then dropped from the URL.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    if (tab) setActiveTab(tab);
    const bank = params.get("bank");
    const bankMessages: Record<string, () => void> = {
      connected: () =>
        toast.success("Bank connected. Choose which account each bank account imports into."),
      cancelled: () => toast.info("Bank connection cancelled."),
      invalid: () => toast.error("That bank link was not valid. Start again from here."),
      error: () => toast.error("The bank connection could not be completed. Try again."),
    };
    if (bank) bankMessages[bank]?.();
    if (tab || bank) window.history.replaceState(null, "", window.location.pathname);
  }, []);
  const [members, setMembers] = useState<TrackerMember[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState(true);
  const [inviteEmail, setInviteEmail] = useState("");
  const [isInviting, setIsInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

  const [aiSettings, setAiSettings] = useState<AISettings>({
    aiEnabled: false,
    aiBaseUrl: "",
    aiApiKey: "",
    aiModel: "",
  });
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [isSavingAi, setIsSavingAi] = useState(false);
  const [aiSaveError, setAiSaveError] = useState<string | null>(null);
  const [aiSaveSuccess, setAiSaveSuccess] = useState<string | null>(null);
  const [showApiKey, setShowApiKey] = useState(false);
  const [hasExistingApiKey, setHasExistingApiKey] = useState(false);

  /** `/api/models` answers a sorted list of model ids. */
  const [models, setModels] = useState<string[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [modelsPopoverOpen, setModelsPopoverOpen] = useState(false);
  const modelsListId = useId();
  const [modelQuery, setModelQuery] = useState("");

  const [isRecategorizingAll, setIsRecategorizingAll] = useState(false);
  const [recategorizeAllProgress, setRecategorizeAllProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [recategorizeAllResult, setRecategorizeAllResult] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const fetchAiSettings = useCallback(async () => {
    try {
      setIsLoadingAi(true);
      const settings = await api.get<TrackerSettingsData>("/api/tracker-settings");
      setAiSettings({
        aiEnabled: settings.aiEnabled,
        aiBaseUrl: settings.aiBaseUrl ?? "",
        // The stored key is never sent to the client; only its presence is.
        aiApiKey: "",
        aiModel: settings.aiModel ?? "",
      });
      setHasExistingApiKey(settings.hasApiKey);
    } catch (err) {
      console.error("Error fetching AI settings:", err);
    } finally {
      setIsLoadingAi(false);
    }
  }, []);

  const fetchModels = useCallback(async () => {
    try {
      setIsLoadingModels(true);
      setModels(await api.get<string[]>("/api/models"));
    } catch {
      setModels([]);
    } finally {
      setIsLoadingModels(false);
    }
  }, []);

  const handleRecategorizeAll = async () => {
    setIsRecategorizingAll(true);
    setRecategorizeAllProgress(null);
    setRecategorizeAllResult(null);

    try {
      // The route answers `{ processed, updated, skipped }`. It used to be read
      // as `meta.ai_categorized` / `meta.fallback`, which never existed, so the
      // result always claimed "0 categorized with AI, 0 by keyword".
      const result = await api.post<RecategorizeAllResult>("/api/ai/categorize-all");

      setRecategorizeAllResult({
        type: "success",
        message: `${result.updated} of ${result.processed} transaction${
          result.processed === 1 ? "" : "s"
        } re-categorized${result.skipped ? `, ${result.skipped} skipped` : ""}`,
      });
    } catch (err) {
      setRecategorizeAllResult({
        type: "error",
        message: errorMessage(err, "Re-categorization failed"),
      });
    } finally {
      setIsRecategorizingAll(false);
      setRecategorizeAllProgress(null);
    }
  };

  const fetchMembers = useCallback(async () => {
    try {
      setIsLoadingMembers(true);
      const data = await api.get<{ members: TrackerMember[]; invitations: Invitation[] }>(
        `/api/trackers/${trackerId}/members`,
      );
      setMembers(data.members ?? []);
      setInvitations(data.invitations ?? []);
    } catch (err) {
      console.error("Error fetching members:", err);
    } finally {
      setIsLoadingMembers(false);
    }
  }, [trackerId]);

  useEffect(() => {
    fetchMembers();
    fetchAiSettings();
  }, [fetchMembers, fetchAiSettings]);

  useEffect(() => {
    if (hasExistingApiKey) {
      fetchModels();
    }
  }, [hasExistingApiKey, fetchModels]);

  const handleSaveAiSettings = async () => {
    try {
      setIsSavingAi(true);
      setAiSaveError(null);
      setAiSaveSuccess(null);

      const body: AISettingsPatch = {
        aiEnabled: aiSettings.aiEnabled,
        aiBaseUrl: aiSettings.aiBaseUrl.trim() || null,
        aiModel: aiSettings.aiModel.trim() || null,
      };

      // An empty field means "keep the stored key", not "clear it" -- the key
      // is never echoed back, so the input is always blank on load.
      if (aiSettings.aiApiKey) {
        body.aiApiKey = aiSettings.aiApiKey;
      }

      // Via the api client: the raw fetch never checked `response.ok`, so a
      // rejected save still reported "AI settings saved successfully".
      const saved = await api.patch<TrackerSettingsData>("/api/tracker-settings", body);
      setAiSettings((prev) => ({
        ...prev,
        aiEnabled: saved.aiEnabled,
        aiBaseUrl: saved.aiBaseUrl ?? "",
        // The key is never echoed back; clear the field once it is stored.
        aiApiKey: "",
        aiModel: saved.aiModel ?? "",
      }));
      setHasExistingApiKey(saved.hasApiKey);
      setShowApiKey(false);
      setAiSaveSuccess("AI settings saved successfully");
    } catch (err) {
      setAiSaveError(errorMessage(err, "Failed to save AI settings"));
    } finally {
      setIsSavingAi(false);
    }
  };

  const handleInvite = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!inviteEmail.trim()) {
      setInviteError("Email is required");
      return;
    }

    try {
      setIsInviting(true);
      setInviteError(null);
      setInviteSuccess(null);

      await api.post(`/api/trackers/${trackerId}/invite`, { email: inviteEmail.trim() });

      setInviteSuccess(`Invitation sent to ${inviteEmail}`);
      setInviteEmail("");
      fetchMembers();
    } catch (err) {
      setInviteError(errorMessage(err, "Failed to send invitation"));
    } finally {
      setIsInviting(false);
    }
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    try {
      await api.delete(`/api/invitations/${invitationId}`);
      fetchMembers();
    } catch (err) {
      console.error("Error revoking invitation:", err);
      toast.error(errorMessage(err, "Failed to revoke invitation"));
    }
  };

  const handleRemoveMember = async (userId: string) => {
    const ok = await confirm({
      title: "Remove this member?",
      description: "They lose access to this tracker. Their transactions stay.",
      confirmLabel: "Remove member",
      destructive: true,
    });
    if (!ok) return;

    try {
      // The route reads `userId` from the query string, not the body; sending
      // it as a body meant every removal came back 400.
      await api.delete(withQuery(`/api/trackers/${trackerId}/members`, { userId }));
      fetchMembers();
    } catch (err) {
      console.error("Error removing member:", err);
      toast.error(errorMessage(err, "Failed to remove member"));
    }
  };

  const isExpired = (expiresAt: string) => {
    return new Date(expiresAt) < new Date();
  };

  return (
    <>
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList
          className={cn(
            "grid w-full",
            isOwner ? "grid-cols-5 lg:w-[750px]" : "grid-cols-3 lg:w-[600px]",
          )}
        >
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="members">
            Members
            {invitations.length > 0 && (
              <Badge variant="secondary" className="ml-2 text-xs">
                {invitations.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="integrations">
            <Plug className="mr-1 h-4 w-4" />
            <span className="hidden sm:inline">Integrations</span>
            <span className="sm:hidden">Connect</span>
          </TabsTrigger>
          {isOwner && (
            <TabsTrigger value="ai">
              <Bot className="mr-1 h-4 w-4" />
              AI
            </TabsTrigger>
          )}
          {isOwner && (
            <TabsTrigger value="admin">
              <Settings className="mr-1 h-4 w-4" />
              Admin
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="general" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Tracker Information</CardTitle>
              <CardDescription>Basic information about your tracker.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="text-sm font-medium">Tracker Name</p>
                <p className="text-sm text-muted-foreground">{trackerName}</p>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                  {isOwner ? (
                    <Crown className="h-5 w-5 text-primary" />
                  ) : (
                    <User className="h-5 w-5 text-primary" />
                  )}
                </div>
                <div>
                  <p className="font-medium">Your Role</p>
                  <Badge variant={isOwner ? "default" : "secondary"}>
                    {isOwner ? "Owner" : "Member"}
                  </Badge>
                </div>
              </div>

              <div className="rounded-lg bg-muted p-4">
                {/* The copy used to promise the owner could "delete this tracker".
                    No rename or delete route exists, so it said something the app
                    cannot do. */}
                <p className="text-sm text-muted-foreground">
                  {isOwner
                    ? "As the owner, you can invite members, manage access, and configure AI for this tracker."
                    : "As a member, you can view and add expenses and incomes to this tracker."}
                </p>
                {isOwner && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    Renaming and deleting a tracker are not available yet.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="members" className="space-y-6">
          {isOwner && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Mail className="h-5 w-5" />
                  Invite Member
                </CardTitle>
                <CardDescription>Send an invitation to join this tracker.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleInvite} className="flex gap-2">
                  <div className="flex-1">
                    <Input
                      type="email"
                      placeholder="Enter email address..."
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      disabled={isInviting}
                      className={cn(inviteError && "border-destructive")}
                    />
                  </div>
                  <Button type="submit" disabled={isInviting}>
                    {isInviting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Mail className="mr-2 h-4 w-4" />
                        Invite
                      </>
                    )}
                  </Button>
                </form>

                {inviteError && (
                  <div className="mt-3 flex items-center gap-2 text-sm text-destructive">
                    <AlertCircle className="h-4 w-4" />
                    {inviteError}
                  </div>
                )}

                {inviteSuccess && (
                  <div className="mt-3 flex items-center gap-2 text-sm text-green-600">
                    <Check className="h-4 w-4" />
                    {inviteSuccess}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Members
              </CardTitle>
              <CardDescription>People who have access to this tracker.</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoadingMembers ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : members.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">No members yet.</p>
              ) : (
                <div className="space-y-3">
                  {members.map((member) => (
                    <div
                      key={member.userId}
                      className="flex items-center justify-between rounded-lg border p-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10">
                          {member.role === "owner" ? (
                            <Crown className="h-4 w-4 text-primary" />
                          ) : (
                            <User className="h-4 w-4 text-muted-foreground" />
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-medium">
                            {member.name?.trim() || member.email}
                            {member.userId === currentUserId && (
                              <span className="font-normal text-muted-foreground"> (You)</span>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {member.name?.trim() ? `${member.email} • ` : ""}
                            Joined {formatDate(member.joined)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={member.role === "owner" ? "default" : "secondary"}>
                          {member.role === "owner" ? "Owner" : "Member"}
                        </Badge>
                        {isOwner && member.role !== "owner" && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive"
                            onClick={() => handleRemoveMember(member.userId)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {isOwner && invitations.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5" />
                  Pending Invitations
                </CardTitle>
                <CardDescription>Invitations waiting to be accepted.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {invitations.map((invitation) => (
                    <div
                      key={invitation.id}
                      className={cn(
                        "flex items-center justify-between rounded-lg border p-3",
                        isExpired(invitation.expiresAt) && "opacity-50",
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted">
                          <Mail className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div>
                          <p className="text-sm font-medium">{invitation.invitedEmail}</p>
                          <p className="text-xs text-muted-foreground">
                            Expires {formatDate(invitation.expiresAt)}
                            {isExpired(invitation.expiresAt) && " • Expired"}
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive"
                        onClick={() => handleRevokeInvitation(invitation.id)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {isOwner && (
          <TabsContent value="ai" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bot className="h-5 w-5" />
                  AI Categorization
                </CardTitle>
                <CardDescription>
                  Configure AI-powered transaction categorization for this tracker. The AI
                  automatically assigns categories to uploaded transactions.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {aiSaveError && (
                  <div className="flex items-center gap-2 text-sm text-destructive">
                    <AlertCircle className="h-4 w-4" />
                    {aiSaveError}
                  </div>
                )}

                {aiSaveSuccess && (
                  <div className="flex items-center gap-2 text-sm text-green-600">
                    <Check className="h-4 w-4" />
                    {aiSaveSuccess}
                  </div>
                )}

                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-semibold">Enable AI Categorization</h3>
                    <p className="max-w-2xl text-sm text-muted-foreground">
                      When enabled, newly uploaded transactions will be automatically categorized
                      using AI. You must configure a LiteLLM connection below.
                    </p>
                  </div>
                  <Switch
                    checked={aiSettings.aiEnabled}
                    onCheckedChange={() => {
                      setAiSettings((prev) => ({ ...prev, aiEnabled: !prev.aiEnabled }));
                      setAiSaveError(null);
                      setAiSaveSuccess(null);
                    }}
                    disabled={isLoadingAi}
                    aria-label="Toggle AI categorization"
                  />
                </div>

                <div className="space-y-4 pt-2">
                  <div className="space-y-1.5">
                    <label htmlFor="ai-base-url" className="text-sm font-semibold">
                      LiteLLM Base URL
                    </label>
                    <p className="text-sm text-muted-foreground">
                      The base URL of your LiteLLM proxy (e.g. http://localhost:4000/v1). Leave
                      empty to use the server default.
                    </p>
                    <Input
                      id="ai-base-url"
                      type="url"
                      placeholder="http://localhost:4000/v1"
                      value={aiSettings.aiBaseUrl}
                      onChange={(e) => {
                        setAiSettings((prev) => ({ ...prev, aiBaseUrl: e.target.value }));
                        setAiSaveError(null);
                        setAiSaveSuccess(null);
                      }}
                      disabled={isLoadingAi}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="ai-api-key" className="text-sm font-semibold">
                      LiteLLM API Key
                    </label>
                    <p className="text-sm text-muted-foreground">
                      The API key for your LiteLLM proxy. This value is stored securely. Leave empty
                      to use the server default.
                    </p>
                    <div className="relative">
                      <Input
                        id="ai-api-key"
                        type={showApiKey ? "text" : "password"}
                        placeholder={
                          hasExistingApiKey ? "•••••••• (unchanged)" : "sk-your-lite-llm-key"
                        }
                        value={aiSettings.aiApiKey}
                        onChange={(e) => {
                          setAiSettings((prev) => ({ ...prev, aiApiKey: e.target.value }));
                          setAiSaveError(null);
                          setAiSaveSuccess(null);
                        }}
                        disabled={isLoadingAi}
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey(!showApiKey)}
                        className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        tabIndex={-1}
                        aria-label={showApiKey ? "Hide API key" : "Show API key"}
                      >
                        {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-sm font-semibold">AI Model</p>
                  <p className="text-sm text-muted-foreground">
                    Select the model used for AI categorization.
                  </p>

                  {!hasExistingApiKey ? (
                    <div className="flex items-center gap-2 rounded-md border bg-muted/50 px-3 py-2">
                      <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground">Save settings to fetch models</p>
                    </div>
                  ) : (
                    <Popover
                      open={modelsPopoverOpen}
                      onOpenChange={(open) => {
                        setModelsPopoverOpen(open);
                        if (open) {
                          setModelQuery(aiSettings.aiModel);
                        }
                      }}
                    >
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          role="combobox"
                          aria-expanded={modelsPopoverOpen}
                          aria-controls={modelsListId}
                          className="flex w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                          disabled={isLoadingModels}
                        >
                          <span className={aiSettings.aiModel ? "" : "text-muted-foreground"}>
                            {aiSettings.aiModel || "Select a model..."}
                          </span>
                          {isLoadingModels ? (
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
                          ) : (
                            <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                          )}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        id={modelsListId}
                        className="w-[--radix-popover-trigger-width] p-0"
                        align="start"
                      >
                        <div className="flex items-center border-b px-3">
                          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <Input
                            placeholder="Type to search or create model..."
                            value={modelQuery}
                            onChange={(e) => setModelQuery(e.target.value)}
                            className="h-9 border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0"
                          />
                          {isLoadingModels && (
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
                          )}
                        </div>
                        <div className="max-h-60 overflow-y-auto p-1">
                          {isLoadingModels ? (
                            <div className="flex items-center justify-center py-6">
                              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                            </div>
                          ) : models.length === 0 ? (
                            <p className="py-6 text-center text-sm text-muted-foreground">
                              No models available
                            </p>
                          ) : (
                            (() => {
                              const filtered = models.filter((m) =>
                                m.toLowerCase().includes(modelQuery.toLowerCase()),
                              );
                              if (filtered.length === 0) {
                                return (
                                  <div className="py-2">
                                    <p className="px-2 py-1 text-sm text-muted-foreground">
                                      No matching models
                                    </p>
                                    {modelQuery.trim() && (
                                      <button
                                        type="button"
                                        className="flex w-full items-center rounded-sm px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground"
                                        onClick={() => {
                                          setAiSettings((prev) => ({
                                            ...prev,
                                            aiModel: modelQuery.trim(),
                                          }));
                                          setAiSaveError(null);
                                          setAiSaveSuccess(null);
                                          setModelQuery("");
                                          setModelsPopoverOpen(false);
                                        }}
                                      >
                                        <Check
                                          className={cn(
                                            "mr-2 h-4 w-4",
                                            aiSettings.aiModel === modelQuery.trim()
                                              ? "opacity-100"
                                              : "opacity-0",
                                          )}
                                        />
                                        Use custom model: {modelQuery.trim()}
                                      </button>
                                    )}
                                  </div>
                                );
                              }
                              return filtered.map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  className={cn(
                                    "flex w-full items-center rounded-sm px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground",
                                    aiSettings.aiModel === m && "bg-accent text-accent-foreground",
                                  )}
                                  onClick={() => {
                                    setAiSettings((prev) => ({ ...prev, aiModel: m }));
                                    setAiSaveError(null);
                                    setAiSaveSuccess(null);
                                    setModelQuery("");
                                    setModelsPopoverOpen(false);
                                  }}
                                >
                                  <Check
                                    className={cn(
                                      "mr-2 h-4 w-4",
                                      aiSettings.aiModel === m ? "opacity-100" : "opacity-0",
                                    )}
                                  />
                                  {m}
                                </button>
                              ));
                            })()
                          )}
                        </div>
                        <div className="border-t p-2">
                          <button
                            type="button"
                            className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                            onClick={() => {
                              setModelsPopoverOpen(false);
                              fetchModels();
                            }}
                          >
                            <RefreshCw className="h-3 w-3" />
                            Refresh model list
                          </button>
                        </div>
                      </PopoverContent>
                    </Popover>
                  )}
                </div>

                <Button
                  onClick={handleSaveAiSettings}
                  disabled={isSavingAi || isLoadingAi}
                  className="gap-2"
                >
                  {isSavingAi ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  Save AI Settings
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5" />
                  Re-categorize All
                </CardTitle>
                <CardDescription>
                  Run AI categorization on all transactions in this tracker. Transfer transactions
                  are excluded. This may take a few moments depending on the number of transactions.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {recategorizeAllResult && (
                  <div
                    className={`flex items-start gap-2 text-sm ${
                      recategorizeAllResult.type === "success"
                        ? "text-green-600"
                        : "text-destructive"
                    }`}
                  >
                    {recategorizeAllResult.type === "success" ? (
                      <Check className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <span>{recategorizeAllResult.message}</span>
                  </div>
                )}

                {isRecategorizingAll && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {recategorizeAllProgress
                        ? `Processing ${recategorizeAllProgress.current} of ${recategorizeAllProgress.total} transactions...`
                        : "Re-categorizing all transactions..."}
                    </span>
                  </div>
                )}

                <Button
                  onClick={handleRecategorizeAll}
                  disabled={isRecategorizingAll}
                  variant="outline"
                  className="gap-2"
                >
                  {isRecategorizingAll ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Re-categorize All Transactions
                </Button>
              </CardContent>
            </Card>

            <AccuracyTrendChart trackerId={trackerId} />
          </TabsContent>
        )}

        <TabsContent value="integrations" className="space-y-6">
          <BankConnectionsPanel isOwner={isOwner} />
          <ClaudeConnectPanel trackerId={trackerId} trackerName={trackerName} />
        </TabsContent>

        {isOwner && (
          <TabsContent value="admin" className="space-y-6">
            <MerchantBackfillPanel />
          </TabsContent>
        )}
      </Tabs>

      <ConfirmDialog {...dialogProps} />
    </>
  );
}
