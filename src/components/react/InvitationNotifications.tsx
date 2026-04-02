"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { 
  Bell, 
  Mail, 
  Loader2, 
  Check, 
  X,
  Building2,
  Users
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Invitation {
  id: number;
  trackerId: number;
  trackerName: string;
  invitedBy: string;
  status: string;
  createdAt: string;
  expiresAt: string;
}

export default function InvitationNotifications() {
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [processingAction, setProcessingAction] = useState<"accept" | "decline" | null>(null);

  const fetchInvitations = useCallback(async () => {
    try {
      setIsLoading(true);
      const response = await fetch("/api/invitations");
      
      if (!response.ok) {
        throw new Error("Failed to fetch invitations");
      }
      
      const data = await response.json();
      setInvitations(data.invitations || []);
    } catch (err) {
      console.error("Error fetching invitations:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInvitations();
    
    // Poll for new invitations every 30 seconds
    const interval = setInterval(fetchInvitations, 30000);
    return () => clearInterval(interval);
  }, [fetchInvitations]);

  const handleAccept = async (invitationId: number) => {
    try {
      setIsProcessing(invitationId);
      setProcessingAction("accept");
      
      const response = await fetch(`/api/invitations/${invitationId}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to accept invitation");
      }

      // Refresh invitations
      await fetchInvitations();
      
      // Close dialog if no more invitations
      setInvitations((prev) => {
        const updated = prev.filter((inv) => inv.id !== invitationId);
        if (updated.length === 0) {
          setOpen(false);
        }
        return updated;
      });
      
      // Reload page to show new tracker data
      window.location.reload();
    } catch (err) {
      console.error("Error accepting invitation:", err);
      alert(err instanceof Error ? err.message : "Failed to accept invitation");
    } finally {
      setIsProcessing(null);
      setProcessingAction(null);
    }
  };

  const handleDecline = async (invitationId: number) => {
    try {
      setIsProcessing(invitationId);
      setProcessingAction("decline");
      
      const response = await fetch(`/api/invitations/${invitationId}/decline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to decline invitation");
      }

      // Refresh invitations
      await fetchInvitations();
      
      // Close dialog if no more invitations
      setInvitations((prev) => {
        const updated = prev.filter((inv) => inv.id !== invitationId);
        if (updated.length === 0) {
          setOpen(false);
        }
        return updated;
      });
    } catch (err) {
      console.error("Error declining invitation:", err);
      alert(err instanceof Error ? err.message : "Failed to decline invitation");
    } finally {
      setIsProcessing(null);
      setProcessingAction(null);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  if (isLoading) {
    return (
      <Button variant="ghost" size="icon" className="relative h-9 w-9" disabled>
        <Bell className="h-5 w-5" />
      </Button>
    );
  }

  if (invitations.length === 0) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="relative h-9 w-9">
          <Bell className="h-5 w-5" />
          <Badge 
            className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs"
            variant="destructive"
          >
            {invitations.length}
          </Badge>
        </Button>
      </DialogTrigger>
      
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Pending Invitations
          </DialogTitle>
          <DialogDescription>
            You have {invitations.length} pending invitation{invitations.length === 1 ? "" : "s"} to join tracker{invitations.length === 1 ? "" : "s"}.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-3 mt-4">
          {invitations.map((invitation) => (
            <Card key={invitation.id}>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-primary" />
                  {invitation.trackerName}
                </CardTitle>
                <CardDescription>
                  Invited by {invitation.invitedBy === "system" ? "system" : "a member"}
                  <br />
                  Expires {formatDate(invitation.expiresAt)}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex gap-2">
                  <Button
                    variant="default"
                    size="sm"
                    className="flex-1"
                    onClick={() => handleAccept(invitation.id)}
                    disabled={isProcessing === invitation.id}
                  >
                    {isProcessing === invitation.id && processingAction === "accept" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Check className="h-4 w-4 mr-2" />
                        Accept
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => handleDecline(invitation.id)}
                    disabled={isProcessing === invitation.id}
                  >
                    {isProcessing === invitation.id && processingAction === "decline" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <X className="h-4 w-4 mr-2" />
                        Decline
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
