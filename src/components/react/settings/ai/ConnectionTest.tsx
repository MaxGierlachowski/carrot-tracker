import { CircleAlert, CircleCheck, PlugZap } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api-client";
import { t } from "@/lib/i18n";
import type { AiProvider, ConnectionTest as TestResult } from "@/shared/types";

interface ConnectionTestProps {
  provider: AiProvider;
  /** The form's unsaved values; an empty key means the stored one. */
  draft: () => { apiKey: string; model: string; baseUrl?: string };
}

/** "Test connection": one request to the provider, the result inline. */
export function ConnectionTest({ provider, draft }: ConnectionTestProps) {
  const [isTesting, setIsTesting] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);

  const run = async () => {
    setIsTesting(true);
    setResult(null);
    const { apiKey, model, baseUrl } = draft();
    try {
      setResult(
        await api.post<TestResult>("/api/ai/test-connection", {
          provider,
          ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
          model: model.trim() || null,
          ...(baseUrl === undefined ? {} : { baseUrl: baseUrl.trim() || null }),
        }),
      );
    } catch (err) {
      setResult({ ok: false, latencyMs: null, message: errorMessage(err, t("The test failed.")) });
    } finally {
      setIsTesting(false);
    }
  };

  const Icon = result?.ok ? CircleCheck : CircleAlert;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Button type="button" variant="outline" size="sm" onClick={run} disabled={isTesting}>
        <PlugZap aria-hidden="true" />
        {isTesting ? t("Testing…") : t("Test connection")}
      </Button>
      <p role="status" className="flex min-w-0 items-start gap-1.5 text-sm">
        {result && (
          <>
            <Icon
              aria-hidden="true"
              className={result.ok ? "mt-0.5 size-4 text-income" : "mt-0.5 size-4 text-destructive"}
            />
            <span className={result.ok ? "text-foreground" : "font-medium text-destructive"}>
              {result.message}
              {result.latencyMs !== null && (
                <span className="text-muted-foreground">
                  {" "}
                  {t("({latencyMs} ms)", { latencyMs: result.latencyMs })}
                </span>
              )}
            </span>
          </>
        )}
      </p>
    </div>
  );
}
