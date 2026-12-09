import { useEffect, useState } from "react";

import type { Artist } from "@/interface/artist";
import { getArtistPage } from "@/service/artistPage";

/** Estado inicial: artista vacío (mismo contrato que devuelve el backend). */
const INITIAL_ARTIST: Artist = {
  browseId: "",
  name: "",
  thumbnail: "",
};

/**
 * Hook que obtiene la página de un artista desde la API de Pixis
 * (POST /v1/artist).
 *
 * SRP: solo orquesta el estado de React y delega la petición HTTP al servicio
 * getArtistPage.
 *
 * - `isLoading` / `error`: indicadores del estado de la petición.
 * - Cancelación: si el browseId cambia, la respuesta anterior se descarta
 *   (evita pintar datos del artista anterior).
 * - Sin browseId no se consulta el endpoint (evita peticiones inútiles).
 */
export default function useArtistPage({ browseId }: { browseId: string }) {
  const [artist, setArtist] = useState<Artist>(INITIAL_ARTIST);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    // Sin identificador no hay página de artista que pedir.
    if (!browseId) {
      setArtist(INITIAL_ARTIST);
      setIsLoading(false);
      setError(null);
      return;
    }

    let isCancelled = false;

    async function loadArtist() {
      setIsLoading(true);
      setError(null);

      try {
        const data = await getArtistPage({
          browseId,
        });
        // Ignora respuestas de una petición ya cancelada.
        if (!isCancelled) setArtist(data);
      } catch (err) {
        if (!isCancelled) setError(err as Error);
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    }

    loadArtist();

    return () => {
      // Al cambiar el browseId, la respuesta en vuelo ya no interesa.
      isCancelled = true;
    };
  }, [browseId]);

  return {
    artist,
    isLoading,
    error,
  };
}
