"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Users, 
  Mail, 
  Loader2, 
  Check, 
  X, 
  Trash2, 
  Crown,
  User,
  AlertCircle,
  Clock,
  Settings
} from "lucide-react";
import { cn } from "@/lib/utils";
import MerchantBackfillPanel from "./MerchantBackfillPanel";

interface Member {
  user_id: string;
  role: "owner" | "member";
  joined_at: string;
  invited_by_user_id: string | null;
}

interface Invitation {
  id: number;
  invited_email: string;
  status: string;
  created_at: string;
  expires_at: string;
}

interface TrackerSettingsProps {
  trackerId: number;
  isOwner: boolean;
}

export default function TrackerSettings({ trackerId, isOwner }: TrackerSettingsProps) {
  const [activeTab, setActiveTab] = useState("general");
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState(true);
  const [inviteEmail, setInviteEmail] = useState("");
  const [isInviting, setIsInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

  const fetchMembers = useCallback(async () => {
    try {
      setIsLoadingMembers(true);
      const response = await fetch(`/api/trackers/${trackerId}/members`);
      
      if (!response.ok) {
        throw new Error("Failed to fetch members");
      }
      
      const data = await response.json();
      setMembers(data.members || []);
      setInvitations(data.invitations || []);
    } catch (err) {
      console.error("Error fetching members:", err);
    } finally {
      setIsLoadingMembers(false);
    }
  }, [trackerId]);

  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);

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
      fetchMembers(); // Refresh the list
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : "Failed to send invitation");
    } finally {
      setIsInviting(false);
    }
  };

  const handleRevokeInvitation = async (invitationId: number) => {
    try {
      const response = await fetch(`/api/invitations/${invitationId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Failed to revoke invitation");
      }

      fetchMembers(); // Refresh the list
    } catch (err) {
      console.error("Error revoking invitation:", err);
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!confirm("Are you sure you want to remove this member?")) {
      return;
    }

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

      fetchMembers(); // Refresh the list
    } catch (err) {
      console.error("Error removing member:", err);
      alert(err instanceof Error ? err.message : "Failed to remove member");
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const isExpired = (expiresAt: string) => {
    return new Date(expiresAt) < new Date();
  };

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
      <TabsList className={cn(
        "grid w-full",
        isOwner ? "grid-cols-3 lg:w-[500px]" : "grid-cols-2 lg:w-[400px]"
      )}>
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
          <TabsTrigger value="admin">
            <Settings className="h-4 w-4 mr-1" />
            Admin
          </TabsTrigger>
        )}
      </TabsList>

      <TabsContent value="general" className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Tracker Information</CardTitle>
            <CardDescription>
              Basic information about your tracker.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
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
              <p className="text-sm text-muted-foreground">
                {isOwner 
                  ? "As the owner, you can invite members, manage access, and delete this tracker."
                  : "As a member, you can view and add expenses and incomes to this tracker."
                }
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
              <CardDescription>
                Send an invitation to join this tracker.
              </CardDescription>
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
                      <Mail className="h-4 w-4 mr-2" />
                      Invite
                    </>
                  )}
                </Button>
              </form>
              
              {inviteError && (
                <div className="flex items-center gap-2 mt-3 text-sm text-destructive">
                  <AlertCircle className="h-4 w-4" />
                  {inviteError}
                </div>
              )}
              
              {inviteSuccess && (
                <div className="flex items-center gap-2 mt-3 text-sm text-green-600">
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
            <CardDescription>
              People who have access to this tracker.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoadingMembers ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : members.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                No members yet.
              </p>
            ) : (
              <div className="space-y-3">
                {members.map((member) => (
                  <div
                    key={member.user_id}
                    className="flex items-center justify-between p-3 rounded-lg border"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center">
                        {member.role === "owner" ? (
                          <Crown className="h-4 w-4 text-primary" />
                        ) : (
                          <User className="h-4 w-4 text-muted-foreground" />
                        )}
                      </div>
                      <div>
                        <p className="font-medium text-sm">
                          {member.user_id === "current-user" ? "You" : "Member"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Joined {formatDate(member.joined_at)}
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
                          onClick={() => handleRemoveMember(member.user_id)}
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
              <CardDescription>
                Invitations waiting to be accepted.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {invitations.map((invitation) => (
                  <div
                    key={invitation.id}
                    className={cn(
                      "flex items-center justify-between p-3 rounded-lg border",
                      isExpired(invitation.expires_at) && "opacity-50"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full bg-muted flex items-center justify-center">
                        <Mail className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div>
                        <p className="font-medium text-sm">
                          {invitation.invited_email}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Sent {formatDate(invitation.created_at)}
                          {isExpired(invitation.expires_at) && " • Expired"}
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
        <TabsContent value="admin" className="space-y-6">
          <MerchantBackfillPanel />
        </TabsContent>
      )}
    </Tabs>
  );
}
