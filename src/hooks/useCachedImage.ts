import { useEffect, useState } from "react";

import { fetchAndCacheImage } from "@/lib/imageCache";

/**
 * Hook que resuelve la URL definitiva de una imagen aplicando caché
 * (fix del error 429).
 *
 * SRP: gestiona únicamente el estado asíncrono; la lógica de red/caché vive
 * en src/lib/imageCache.ts.
 *
 * Mientras se resuelve devuelve `undefined` (placeholder); después devuelve la
 * data URL cacheada o la URL original como fallback.
 */
export function useCachedImage(imageUrl: string,errorImageUrl?: string): string | undefined {
  const [resolvedSrc, setResolvedSrc] = useState<string | undefined>(undefined);

  useEffect(() => {
    // Sin URL no hay nada que resolver.
    if (!imageUrl) {
      setResolvedSrc(errorImageUrl);
      return;
    }

    let isCancelled = false;
    // Placeholder mientras se consulta la caché/red.
    setResolvedSrc(errorImageUrl);

    // fetchAndCacheImage nunca rechaza: devuelve data URL o URL original.
    fetchAndCacheImage(imageUrl).then((cachedSrc) => {
      if (!isCancelled) setResolvedSrc(cachedSrc);
    });

    return () => {
      isCancelled = true;
    };
  }, [imageUrl]);

  return resolvedSrc;
}
