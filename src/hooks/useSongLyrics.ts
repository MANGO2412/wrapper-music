import { useEffect, useState } from "react";

import type { Lyrics } from "@/interface/lyrics";
import { getSongLyrics } from "@/service/songLyrics";

/** Estado inicial: sin letra y sin error. */
const INITIAL_LYRICS: Lyrics = { text: "" };

/**
 * Hook que obtiene la letra de una canción desde la API de Pixis
 * (POST /v1/song/lyrics).
 *
 * SRP: solo orquesta el estado de React y delega la petición HTTP al servicio
 * getSongLyrics.
 *
 * - Sin videoid no se consulta el endpoint (evita peticiones inútiles).
 * - Al cambiar de canción (nuevo videoid) se vuelve a pedir la letra.
 */
export default function useSongLyrics({ videoid }: { videoid: string }) {
  const [lyrics, setLyrics] = useState<Lyrics>(INITIAL_LYRICS);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    // Sin canción en reproducción no hay letra que pedir.
    if (!videoid) {
      setLyrics(INITIAL_LYRICS);
      setIsLoading(false);
      setError(null);
      return;
    }

    let isCancelled = false;

    async function loadLyrics() {
      setIsLoading(true);
      setError(null);

      try {
        const data = await getSongLyrics({
          videoid,
        });
        if (!isCancelled) setLyrics(data);
      } catch (err) {
        if (!isCancelled) setError(err as Error);
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    }

    loadLyrics();

    return () => {
      isCancelled = true;
    };
  }, [videoid]);

  return {
    ...lyrics,
    isLoading,
    error,
  };
}
