import { Calendar, Plane, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/hooks/useConfirm";
import { api } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Trip } from "@/shared/types";

interface TripCardProps {
  trip: Trip;
  onDelete: (id: string) => void;
}

function TripCard({ trip, onDelete }: TripCardProps) {
  const [isHovered, setIsHovered] = useState(false);

  const startDate = formatDate(trip.startDate);
  const endDate = formatDate(trip.endDate);

  return (
    <a
      href={`/dashboard/trips/${trip.id}`}
      className="group relative block"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <Card className="h-full overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
        <div className="relative h-40 overflow-hidden">
          {trip.coverPhotoUrl ? (
            <img
              src={trip.coverPhotoUrl}
              alt={trip.title}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="from-primary/20 to-primary/5 flex h-full w-full items-center justify-center bg-gradient-to-br">
              <Plane className="text-primary/30 h-16 w-16" />
            </div>
          )}
          <div
            className={cn(
              "absolute inset-0 flex items-center justify-center bg-black/40 transition-opacity duration-200",
              isHovered ? "opacity-100" : "opacity-0",
            )}
          >
            <button
              onClick={(e) => {
                e.preventDefault();
                onDelete(trip.id);
              }}
              className="rounded-full bg-red-500 p-2 text-white transition-colors hover:bg-red-600"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
        <CardContent className="p-4">
          <h3 className="mb-1 truncate text-lg font-semibold">{trip.title}</h3>
          {trip.description && (
            <p className="text-muted-foreground mb-2 line-clamp-2 text-sm">{trip.description}</p>
          )}
          {(startDate || endDate) && (
            <div className="text-muted-foreground flex items-center gap-1 text-xs">
              <Calendar className="h-3 w-3" />
              <span>
                {startDate && endDate ? `${startDate} - ${endDate}` : startDate || endDate}
              </span>
            </div>
          )}
        </CardContent>
      </Card>
    </a>
  );
}

export function TripsGrid() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [coverPhotoUrl, setCoverPhotoUrl] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const fetchTrips = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await api.get<Trip[]>("/api/trips");
      setTrips(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTrips();
  }, [fetchTrips]);

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || null,
          cover_photo_url: coverPhotoUrl.trim() || null,
          start_date: startDate || null,
          end_date: endDate || null,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to create trip");
      }

      // Reset form
      setTitle("");
      setDescription("");
      setCoverPhotoUrl("");
      setStartDate("");
      setEndDate("");
      setIsCreateDialogOpen(false);

      // Refresh trips
      fetchTrips();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const { confirm, dialogProps } = useConfirm();

  const handleDeleteTrip = async (id: string) => {
    const ok = await confirm({
      title: "Delete this trip?",
      description: "The transactions on it are kept; only the trip is removed.",
      confirmLabel: "Delete trip",
      destructive: true,
    });
    if (!ok) return;

    try {
      const response = await fetch(`/api/trips/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Failed to delete trip");
      }

      // Refresh trips
      fetchTrips();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="border-primary h-8 w-8 animate-spin rounded-full border-b-2" />
      </div>
    );
  }

  return (
    <>
      <div className="space-y-6">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold">Your Trips</h2>
          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Create Trip
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[500px]">
              <DialogHeader>
                <DialogTitle>Create New Trip</DialogTitle>
                <DialogDescription>
                  Add a new trip to track your travel expenses and income.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateTrip} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="title">Trip Title *</Label>
                  <Input
                    id="title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Summer Vacation in Japan"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief description of your trip..."
                    rows={3}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="coverPhotoUrl">Cover Photo URL</Label>
                  <Input
                    id="coverPhotoUrl"
                    value={coverPhotoUrl}
                    onChange={(e) => setCoverPhotoUrl(e.target.value)}
                    placeholder="https://example.com/photo.jpg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="startDate">Start Date</Label>
                    <Input
                      id="startDate"
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="endDate">End Date</Label>
                    <Input
                      id="endDate"
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsCreateDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? "Creating..." : "Create Trip"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {trips.length === 0 ? (
          <Card className="py-12">
            <CardContent className="text-center">
              <Plane className="text-muted-foreground/50 mx-auto mb-4 h-16 w-16" />
              <h3 className="mb-2 text-lg font-medium">No trips yet</h3>
              <p className="text-muted-foreground mb-4">
                Create your first trip to start tracking travel expenses.
              </p>
              <Button onClick={() => setIsCreateDialogOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Create Your First Trip
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {trips.map((trip) => (
              <TripCard key={trip.id} trip={trip} onDelete={handleDeleteTrip} />
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog {...dialogProps} />
    </>
  );
}
