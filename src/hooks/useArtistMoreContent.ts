import { useEffect, useState } from "react";

import type {
  ArtistMoreContentRequest,
  ArtistMoreContentResult,
} from "@/interface/artistMoreContent";
import { getArtistMoreContent } from "@/service/artistMoreContent";

type SettledRequest = {
  request: ArtistMoreContentRequest;
} & (
  | { data: ArtistMoreContentResult; error: null }
  | { data: null; error: Error }
);

export function useArtistMoreContent(request: ArtistMoreContentRequest | null) {
  const [settled, setSettled] = useState<SettledRequest | null>(null);

  useEffect(() => {
    if (!request) return;

    const controller = new AbortController();
    void getArtistMoreContent(request, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setSettled({ request, data, error: null });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setSettled({
            request,
            data: null,
            error: error instanceof Error ? error : new Error(String(error)),
          });
        }
      });

    return () => controller.abort();
  }, [request]);

  const current = settled?.request === request ? settled : null;
  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    isLoading: Boolean(request && !current),
  };
}
