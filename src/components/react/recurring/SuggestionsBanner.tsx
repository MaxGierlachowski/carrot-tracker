import { Sparkles } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useRecurringSuggestions } from "@/hooks/useRecurring";

import { SuggestionsDialog } from "./SuggestionsDialog";

/** "We found N recurring payments", with the list a click away. */
export function SuggestionsBanner() {
  const { suggestions } = useRecurringSuggestions();
  const [isOpen, setIsOpen] = useState(false);
  if (suggestions.length === 0 && !isOpen) return null;

  const names = suggestions.slice(0, 2).map((s) => s.description);
  const more = suggestions.length - names.length;
  const count = suggestions.length;

  return (
    <>
      <div
        role="status"
        className="flex flex-wrap items-center gap-3 rounded-xl bg-ai-soft py-3 pr-3 pl-4 text-sm"
      >
        <Sparkles aria-hidden="true" className="size-5 shrink-0 text-ai" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            We found {count} recurring {count === 1 ? "payment" : "payments"}
          </p>
          <p className="text-muted-foreground">
            {names.join(" and ")}
            {more > 0 && ` and ${more} more`} {count === 1 ? "repeats" : "repeat"} regularly. Turn{" "}
            {count === 1 ? "it" : "them"} into a series to plan ahead.
          </p>
        </div>
        <Button variant="outline" size="sm" className="border-ai" onClick={() => setIsOpen(true)}>
          Review
        </Button>
      </div>
      <SuggestionsDialog open={isOpen} onOpenChange={setIsOpen} suggestions={suggestions} />
    </>
  );
}
