import { useEffect, useState } from "react";

import type { RelatedPage } from "@/interface/relatedPage";
import { getRelatedPage } from "@/service/relatedPage";

const lastCatalogByUser = new Map<string, RelatedPage>();

interface RelatedPageResult {
  userId: string;
  videoid: string;
  attempt: number;
  error: Error | null;
}

export default function useRelatedPage({ userId, videoid }: { userId?: string; videoid: string }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<RelatedPageResult | null>(null);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();

    void getRelatedPage({ videoid }, controller.signal)
      .then((catalog) => {
        if (controller.signal.aborted) return;
        lastCatalogByUser.set(userId, catalog);
        setResult({ userId, videoid, attempt, error: null });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setResult({
          userId,
          videoid,
          attempt,
          error: error instanceof Error ? error : new Error(String(error)),
        });
      });

    return () => controller.abort();
  }, [userId, videoid, attempt]);

  const currentResult = result && result.userId === userId && result.videoid === videoid && result.attempt === attempt
    ? result
    : null;
  return {
    catalog: userId ? lastCatalogByUser.get(userId) : undefined,
    error: currentResult?.error ?? null,
    retry: () => setAttempt((previous) => previous + 1),
  };
}
