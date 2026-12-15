import { Landmark, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApi } from "@/hooks/useApi";
import type { BankOption } from "@/shared/types";

const countries = [
  { code: "AT", label: "Austria" },
  { code: "DE", label: "Germany" },
  { code: "CH", label: "Switzerland" },
  { code: "IT", label: "Italy" },
  { code: "NL", label: "Netherlands" },
  { code: "FR", label: "France" },
  { code: "ES", label: "Spain" },
];

interface BankPickerProps {
  connectingBank: string | null;
  onConnect: (bank: { name: string; country: string }) => void;
  onCancel: () => void;
}

/** Choose a country and a bank to start the consent flow at the bank. */
export function BankPicker({ connectingBank, onConnect, onCancel }: BankPickerProps) {
  const [country, setCountry] = useState("AT");
  const [query, setQuery] = useState("");
  const {
    data: banks,
    isLoading,
    error,
  } = useApi<BankOption[]>("/api/bank/banks", {
    params: { country },
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = banks ?? [];
    return (q ? list.filter((b) => b.name.toLowerCase().includes(q)) : list).slice(0, 60);
  }, [banks, query]);

  return (
    <SectionCard
      title="Connect a bank"
      description="You log in at your bank and approve read access. Carrot Tracker never sees your banking password."
      action={
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)]">
          <Field id="bank-country" label="Country">
            <Select value={country} onValueChange={setCountry}>
              <SelectTrigger id="bank-country" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {countries.map((c) => (
                  <SelectItem key={c.code} value={c.code}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="bank-search" label="Bank">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="bank-search"
                placeholder="Search, e.g. N26, Erste"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          </Field>
        </div>
        {isLoading ? (
          <LoadingSkeleton count={3} label="Loading banks" />
        ) : error ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : filtered.length === 0 ? (
          <EmptyState title="No bank found" description="Try another name or country." />
        ) : (
          <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto" aria-label="Banks">
            {filtered.map((b) => (
              <li key={`${b.country}-${b.name}`}>
                <button
                  type="button"
                  onClick={() => onConnect(b)}
                  disabled={connectingBank !== null}
                  className="flex min-h-11 w-full items-center gap-3 rounded-md px-2 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
                >
                  {b.logo ? (
                    <img src={b.logo} alt="" className="size-7 rounded object-contain" />
                  ) : (
                    <Landmark aria-hidden="true" className="size-7 p-1 text-muted-foreground" />
                  )}
                  <span className="flex-1">{b.name}</span>
                  {b.beta && <Badge variant="outline">Beta</Badge>}
                  {connectingBank === b.name && (
                    <span className="text-xs text-muted-foreground">Opening…</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionCard>
  );
}
