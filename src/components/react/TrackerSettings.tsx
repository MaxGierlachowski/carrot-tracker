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
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
import { api } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  Invitation,
  TrackerMember,
  TrackerSettings as TrackerSettingsData,
} from "@/shared/types";

import AccuracyTrendChart from "./AccuracyTrendChart";
import MerchantBackfillPanel from "./MerchantBackfillPanel";

interface AISettings {
  ai_enabled: boolean;
  ai_base_url: string;
  ai_api_key: string;
  ai_model: string;
}

interface TrackerSettingsProps {
  trackerId: string;
  isOwner: boolean;
}

export default function TrackerSettings({ trackerId, isOwner }: TrackerSettingsProps) {
  const [activeTab, setActiveTab] = useState("general");
  const { confirm, dialogProps } = useConfirm();
  const [members, setMembers] = useState<TrackerMember[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState(true);
  const [inviteEmail, setInviteEmail] = useState("");
  const [isInviting, setIsInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

  const [aiSettings, setAiSettings] = useState<AISettings>({
    ai_enabled: false,
    ai_base_url: "",
    ai_api_key: "",
    ai_model: "",
  });
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [isSavingAi, setIsSavingAi] = useState(false);
  const [aiSaveError, setAiSaveError] = useState<string | null>(null);
  const [aiSaveSuccess, setAiSaveSuccess] = useState<string | null>(null);
  const [showApiKey, setShowApiKey] = useState(false);
  const [hasExistingApiKey, setHasExistingApiKey] = useState(false);

  const [models, setModels] = useState<{ id: string }[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [modelsPopoverOpen, setModelsPopoverOpen] = useState(false);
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
        ai_enabled: settings.aiEnabled,
        ai_base_url: settings.aiBaseUrl ?? "",
        // The stored key is never sent to the client; only its presence is.
        ai_api_key: "",
        ai_model: settings.aiModel ?? "",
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
      const response = await fetch("/api/models");

      if (!response.ok) {
        setModels([]);
        return;
      }

      const data = await response.json();
      setModels(data.models || []);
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
      const response = await fetch("/api/ai/categorize-all", {
        method: "POST",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Re-categorization failed");
      }

      setRecategorizeAllResult({
        type: "success",
        message: `${result.meta?.ai_categorized ?? 0} categorized with AI, ${result.meta?.fallback ?? 0} by keyword${result.meta?.batch_errors ? ` (${result.meta.batch_errors.length} batch errors)` : ""}`,
      });
    } catch (err) {
      setRecategorizeAllResult({
        type: "error",
        message: err instanceof Error ? err.message : "Re-categorization failed",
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

      const body: Record<string, unknown> = {
        ai_enabled: aiSettings.ai_enabled,
      };

      if (aiSettings.ai_base_url !== undefined) {
        body.ai_base_url = aiSettings.ai_base_url || null;
      }

      if (aiSettings.ai_api_key) {
        body.ai_api_key = aiSettings.ai_api_key;
      }

      if (aiSettings.ai_model !== undefined) {
        body.ai_model = aiSettings.ai_model || null;
      }

      const response = await fetch("/api/tracker-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to save AI settings");
      }

      const data = await response.json();
      if (data.settings) {
        setAiSettings((prev) => ({
          ...prev,
          ai_enabled: data.settings.ai_enabled ?? prev.ai_enabled,
          ai_base_url: data.settings.ai_base_url ?? prev.ai_base_url,
          ai_api_key: "",
          ai_model: data.settings.ai_model ?? prev.ai_model,
        }));
        setHasExistingApiKey(true);
      }
      setShowApiKey(false);
      setAiSaveSuccess("AI settings saved successfully");
    } catch (err) {
      setAiSaveError(err instanceof Error ? err.message : "Failed to save AI settings");
    } finally {
      setIsSavingAi(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!inviteEmail.trim()) {
      setInviteError("Email is required");
      return;
    }

    try {
      setIsInviting(true);
      setInviteError(null);
      setInviteSuccess(null);

      const response = await fetch(`/api/trackers/${trackerId}/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail.trim() }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to send invitation");
      }

      setInviteSuccess(`Invitation sent to ${inviteEmail}`);
      setInviteEmail("");
      fetchMembers();
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : "Failed to send invitation");
    } finally {
      setIsInviting(false);
    }
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    try {
      const response = await fetch(`/api/invitations/${invitationId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Failed to revoke invitation");
      }

      fetchMembers();
    } catch (err) {
      console.error("Error revoking invitation:", err);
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
      const response = await fetch(`/api/trackers/${trackerId}/members`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to remove member");
      }

      fetchMembers();
    } catch (err) {
      console.error("Error removing member:", err);
      toast.error(err instanceof Error ? err.message : "Failed to remove member");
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
            isOwner ? "grid-cols-4 lg:w-[600px]" : "grid-cols-2 lg:w-[400px]",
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
              <div className="flex items-center gap-3">
                <div className="bg-primary/10 flex h-10 w-10 items-center justify-center rounded-full">
                  {isOwner ? (
                    <Crown className="text-primary h-5 w-5" />
                  ) : (
                    <User className="text-primary h-5 w-5" />
                  )}
                </div>
                <div>
                  <p className="font-medium">Your Role</p>
                  <Badge variant={isOwner ? "default" : "secondary"}>
                    {isOwner ? "Owner" : "Member"}
                  </Badge>
                </div>
              </div>

              <div className="bg-muted rounded-lg p-4">
                <p className="text-muted-foreground text-sm">
                  {isOwner
                    ? "As the owner, you can invite members, manage access, configure AI, and delete this tracker."
                    : "As a member, you can view and add expenses and incomes to this tracker."}
                </p>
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
                  <div className="text-destructive mt-3 flex items-center gap-2 text-sm">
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
                  <Loader2 className="text-muted-foreground h-6 w-6 animate-spin" />
                </div>
              ) : members.length === 0 ? (
                <p className="text-muted-foreground py-8 text-center text-sm">No members yet.</p>
              ) : (
                <div className="space-y-3">
                  {members.map((member) => (
                    <div
                      key={member.userId}
                      className="flex items-center justify-between rounded-lg border p-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="bg-primary/10 flex h-9 w-9 items-center justify-center rounded-full">
                          {member.role === "owner" ? (
                            <Crown className="text-primary h-4 w-4" />
                          ) : (
                            <User className="text-muted-foreground h-4 w-4" />
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-medium">
                            {member.userId === "current-user" ? "You" : "Member"}
                          </p>
                          <p className="text-muted-foreground text-xs">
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
                            className="text-destructive h-8 w-8"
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
                        <div className="bg-muted flex h-9 w-9 items-center justify-center rounded-full">
                          <Mail className="text-muted-foreground h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-sm font-medium">{invitation.invitedEmail}</p>
                          <p className="text-muted-foreground text-xs">
                            Expires {formatDate(invitation.expiresAt)}
                            {isExpired(invitation.expiresAt) && " • Expired"}
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive h-8 w-8"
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
                  <div className="text-destructive flex items-center gap-2 text-sm">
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
                    <p className="text-muted-foreground max-w-2xl text-sm">
                      When enabled, newly uploaded transactions will be automatically categorized
                      using AI. You must configure a LiteLLM connection below.
                    </p>
                  </div>
                  <Switch
                    checked={aiSettings.ai_enabled}
                    onCheckedChange={() => {
                      setAiSettings((prev) => ({ ...prev, ai_enabled: !prev.ai_enabled }));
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
                    <p className="text-muted-foreground text-sm">
                      The base URL of your LiteLLM proxy (e.g. http://localhost:4000/v1). Leave
                      empty to use the server default.
                    </p>
                    <Input
                      id="ai-base-url"
                      type="url"
                      placeholder="http://localhost:4000/v1"
                      value={aiSettings.ai_base_url}
                      onChange={(e) => {
                        setAiSettings((prev) => ({ ...prev, ai_base_url: e.target.value }));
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
                    <p className="text-muted-foreground text-sm">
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
                        value={aiSettings.ai_api_key}
                        onChange={(e) => {
                          setAiSettings((prev) => ({ ...prev, ai_api_key: e.target.value }));
                          setAiSaveError(null);
                          setAiSaveSuccess(null);
                        }}
                        disabled={isLoadingAi}
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey(!showApiKey)}
                        className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2"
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
                  <p className="text-muted-foreground text-sm">
                    Select the model used for AI categorization.
                  </p>

                  {!hasExistingApiKey ? (
                    <div className="bg-muted/50 flex items-center gap-2 rounded-md border px-3 py-2">
                      <Search className="text-muted-foreground h-4 w-4 shrink-0" />
                      <p className="text-muted-foreground text-sm">Save settings to fetch models</p>
                    </div>
                  ) : (
                    <Popover
                      open={modelsPopoverOpen}
                      onOpenChange={(open) => {
                        setModelsPopoverOpen(open);
                        if (open) {
                          setModelQuery(aiSettings.ai_model);
                        }
                      }}
                    >
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          role="combobox"
                          aria-expanded={modelsPopoverOpen}
                          className="border-input bg-background ring-offset-background placeholder:text-muted-foreground focus:ring-ring flex w-full items-center justify-between rounded-md border px-3 py-2 text-sm focus:ring-2 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                          disabled={isLoadingModels}
                        >
                          <span className={aiSettings.ai_model ? "" : "text-muted-foreground"}>
                            {aiSettings.ai_model || "Select a model..."}
                          </span>
                          {isLoadingModels ? (
                            <Loader2 className="text-muted-foreground h-4 w-4 shrink-0 animate-spin" />
                          ) : (
                            <ChevronsUpDown className="text-muted-foreground h-4 w-4 shrink-0" />
                          )}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        className="w-[--radix-popover-trigger-width] p-0"
                        align="start"
                      >
                        <div className="flex items-center border-b px-3">
                          <Search className="text-muted-foreground h-4 w-4 shrink-0" />
                          <Input
                            placeholder="Type to search or create model..."
                            value={modelQuery}
                            onChange={(e) => setModelQuery(e.target.value)}
                            className="h-9 border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0"
                          />
                          {isLoadingModels && (
                            <Loader2 className="text-muted-foreground h-4 w-4 shrink-0 animate-spin" />
                          )}
                        </div>
                        <div className="max-h-60 overflow-y-auto p-1">
                          {isLoadingModels ? (
                            <div className="flex items-center justify-center py-6">
                              <Loader2 className="text-muted-foreground h-5 w-5 animate-spin" />
                            </div>
                          ) : models.length === 0 ? (
                            <p className="text-muted-foreground py-6 text-center text-sm">
                              No models available
                            </p>
                          ) : (
                            (() => {
                              const filtered = models.filter((m) =>
                                m.id.toLowerCase().includes(modelQuery.toLowerCase()),
                              );
                              if (filtered.length === 0) {
                                return (
                                  <div className="py-2">
                                    <p className="text-muted-foreground px-2 py-1 text-sm">
                                      No matching models
                                    </p>
                                    {modelQuery.trim() && (
                                      <button
                                        type="button"
                                        className="hover:bg-accent hover:text-accent-foreground flex w-full items-center rounded-sm px-2 py-1.5 text-sm"
                                        onClick={() => {
                                          setAiSettings((prev) => ({
                                            ...prev,
                                            ai_model: modelQuery.trim(),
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
                                            aiSettings.ai_model === modelQuery.trim()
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
                                  key={m.id}
                                  type="button"
                                  className={cn(
                                    "hover:bg-accent hover:text-accent-foreground flex w-full items-center rounded-sm px-2 py-1.5 text-sm",
                                    aiSettings.ai_model === m.id &&
                                      "bg-accent text-accent-foreground",
                                  )}
                                  onClick={() => {
                                    setAiSettings((prev) => ({ ...prev, ai_model: m.id }));
                                    setAiSaveError(null);
                                    setAiSaveSuccess(null);
                                    setModelQuery("");
                                    setModelsPopoverOpen(false);
                                  }}
                                >
                                  <Check
                                    className={cn(
                                      "mr-2 h-4 w-4",
                                      aiSettings.ai_model === m.id ? "opacity-100" : "opacity-0",
                                    )}
                                  />
                                  {m.id}
                                </button>
                              ));
                            })()
                          )}
                        </div>
                        <div className="border-t p-2">
                          <button
                            type="button"
                            className="text-muted-foreground hover:bg-accent hover:text-accent-foreground flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-xs"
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
                  <div className="text-muted-foreground flex items-center gap-2 text-sm">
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
