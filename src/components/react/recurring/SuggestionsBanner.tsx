import { Sparkles } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useRecurringSuggestions } from "@/hooks/useRecurring";
import { getLanguage, t, tn } from "@/lib/i18n";

import { SuggestionsDialog } from "./SuggestionsDialog";

const joinNames = (names: string[]) => new Intl.ListFormat(getLanguage()).format(names);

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
            {tn("We found {count} recurring payment", "We found {count} recurring payments", count)}
          </p>
          <p className="text-muted-foreground">
            {count === 1
              ? t("{name} repeats regularly. Turn it into a series to plan ahead.", {
                  name: names[0],
                })
              : t("{names} repeat regularly. Turn them into a series to plan ahead.", {
                  names: joinNames(
                    more > 0 ? [...names, t("{count} more", { count: more })] : names,
                  ),
                })}
          </p>
        </div>
        <Button variant="outline" size="sm" className="border-ai" onClick={() => setIsOpen(true)}>
          {t("Review")}
        </Button>
      </div>
      <SuggestionsDialog open={isOpen} onOpenChange={setIsOpen} suggestions={suggestions} />
    </>
  );
}
