import { useEffect, useState } from "react";

import type { AlbumPageResponse } from "@/interface/album";
import { getAlbumPage } from "@/service/albumPage";

interface AlbumResult {
  browseId: string;
  data: AlbumPageResponse | null;
  error: Error | null;
}

export function useAlbumPage({ browseId }: { browseId: string }) {
  const [result, setResult] = useState<AlbumResult | null>(null);

  useEffect(() => {
    if (!browseId) return;

    const controller = new AbortController();
    void getAlbumPage(browseId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult({ browseId, data, error: null });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({
            browseId,
            data: null,
            error: error instanceof Error ? error : new Error(String(error)),
          });
        }
      });

    return () => controller.abort();
  }, [browseId]);

  const current = result?.browseId === browseId ? result : null;
  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    isLoading: Boolean(browseId && !current),
  };
}
