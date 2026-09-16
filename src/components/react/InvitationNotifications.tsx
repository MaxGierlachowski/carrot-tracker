import { Bell, Building2, Check, Loader2, Mail, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import type { Invitation } from "@/shared/types";

export default function InvitationNotifications() {
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [processingAction, setProcessingAction] = useState<"accept" | "decline" | null>(null);

  /**
   * `showLoading` is only for the first load. A poll that flips `isLoading`
   * swaps the bell for its disabled placeholder every thirty seconds.
   */
  const fetchInvitations = useCallback(async ({ showLoading = false } = {}) => {
    try {
      if (showLoading) setIsLoading(true);
      const data = await api.get<Invitation[]>("/api/invitations");
      setInvitations(data || []);
    } catch (err) {
      console.error("Error fetching invitations:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInvitations({ showLoading: true });

    // Poll for new invitations, but only while the tab is in front: this
    // component sits on every dashboard page, and a background tab was costing
    // a request every thirty seconds that nobody could see. Coming back to the
    // tab refreshes immediately rather than waiting out the interval.
    const poll = () => {
      if (document.visibilityState === "visible") fetchInvitations();
    };
    const interval = setInterval(poll, 30000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [fetchInvitations]);

  const handleAccept = async (invitationId: string) => {
    try {
      setIsProcessing(invitationId);
      setProcessingAction("accept");

      await api.post(`/api/invitations/${invitationId}/accept`);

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
      toast.error(errorMessage(err, "Failed to accept invitation"));
    } finally {
      setIsProcessing(null);
      setProcessingAction(null);
    }
  };

  const handleDecline = async (invitationId: string) => {
    try {
      setIsProcessing(invitationId);
      setProcessingAction("decline");

      await api.post(`/api/invitations/${invitationId}/decline`);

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
      toast.error(errorMessage(err, "Failed to decline invitation"));
    } finally {
      setIsProcessing(null);
      setProcessingAction(null);
    }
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
            className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center p-0 text-xs"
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
            You have {invitations.length} pending invitation{invitations.length === 1 ? "" : "s"} to
            join tracker{invitations.length === 1 ? "" : "s"}.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-3">
          {invitations.map((invitation) => (
            <Card key={invitation.id}>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Building2 className="text-primary h-4 w-4" />
                  {invitation.trackerName}
                </CardTitle>
                <CardDescription>
                  Invited to {invitation.trackerName}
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
                        <Check className="mr-2 h-4 w-4" />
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
                        <X className="mr-2 h-4 w-4" />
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
