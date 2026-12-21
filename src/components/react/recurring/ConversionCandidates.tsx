import { Loader2, Plus, Search } from "lucide-react";
import { useState } from "react";

import { Amount } from "@/components/react/shared/Amount";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { api, errorMessage } from "@/lib/api-client";
import { formatPattern, parseDateString } from "@/lib/format";
import { t } from "@/lib/i18n";
import { searchToLink } from "@/lib/recurring/search";
import type { Transaction } from "@/shared/types";

interface ConversionCandidatesProps {
  source: Transaction;
  candidates: Transaction[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
  /** A booking found by search joins the list, selected. */
  onAdd: (transaction: Transaction) => void;
  isDetecting: boolean;
}

/** The look-alike bookings to attach to the new series, plus a search for more. */
export function ConversionCandidates({
  source,
  candidates,
  selected,
  onToggle,
  onToggleAll,
  onAdd,
  isDetecting,
}: ConversionCandidatesProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Transaction[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setIsSearching(true);
    setError(null);
    try {
      setResults(await searchToLink(api, query, source, candidates));
    } catch (err) {
      setError(errorMessage(err, t("Search failed")));
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <section aria-labelledby="candidates-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h3 id="candidates-title" className="text-sm font-semibold">
          {t("Earlier bookings of the same payment")}
        </h3>
        {candidates.length > 0 && (
          <Button variant="ghost" size="sm" onClick={onToggleAll}>
            {selected.size === candidates.length ? t("Select none") : t("Select all")}
          </Button>
        )}
      </div>
      {isDetecting ? (
        <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> {t("Looking for similar bookings…")}
        </p>
      ) : candidates.length === 0 ? (
        <p className="rounded-lg border px-4 py-4 text-sm text-muted-foreground">
          {t("None found. Only this booking starts the series, or search for more below.")}
        </p>
      ) : (
        <ul className="max-h-60 overflow-y-auto rounded-lg border">
          {candidates.map((tx) => (
            <li key={tx.id} className="border-b last:border-b-0">
              <label
                htmlFor={`candidate-${tx.id}`}
                className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted/60"
              >
                <Checkbox
                  id={`candidate-${tx.id}`}
                  checked={selected.has(tx.id)}
                  onCheckedChange={() => onToggle(tx.id)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{tx.description}</span>
                  <span className="block text-xs text-muted-foreground">
                    {formatPattern(parseDateString(tx.date), "d MMM yyyy")}
                  </span>
                </span>
                <Amount value={tx.amount} kind={tx.type} />
              </label>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={search} className="flex gap-2" role="search">
        <div className="relative flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            aria-label={t("Search more bookings")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search more bookings by name")}
            className="pl-9"
          />
        </div>
        <Button type="submit" variant="outline" disabled={isSearching || !query.trim()}>
          {isSearching && <Loader2 className="animate-spin" />}
          {t("Search")}
        </Button>
      </form>
      {error && <p className="text-sm font-medium text-expense">{error}</p>}
      {results && (
        <ul aria-label={t("Search results")} className="max-h-48 overflow-y-auto rounded-lg border">
          {results.length === 0 && (
            <li className="px-3 py-3 text-sm text-muted-foreground">
              {t("No other bookings match.")}
            </li>
          )}
          {results.map((tx) => (
            <li
              key={tx.id}
              className="flex min-h-12 items-center gap-3 border-b px-3 py-1 text-sm last:border-b-0"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate">{tx.description}</span>
                <span className="block text-xs text-muted-foreground">
                  {formatPattern(parseDateString(tx.date), "d MMM yyyy")}
                </span>
              </span>
              <Amount value={tx.amount} kind={tx.type} />
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("Add {description} from {date}", {
                  description: tx.description,
                  date: formatPattern(parseDateString(tx.date), "d MMM yyyy"),
                })}
                onClick={() => {
                  onAdd(tx);
                  setResults((r) => r?.filter((x) => x.id !== tx.id) ?? null);
                }}
              >
                <Plus />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
