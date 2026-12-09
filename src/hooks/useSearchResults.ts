import { useEffect, useState } from "react";

import type { SearchResults } from "@/interface/searchResults";
import { getSearchResults } from "@/service/searchResults";

// Estado inicial: página vacía sin token de continuación.
const INITIAL_SEARCH_RESULTS: SearchResults = {
  contents: [],
  nextToken: undefined,
};

/**
 * Caché de resultados ya consultados (query + filtro).
 *
 * Map a nivel de MÓDULO: sobrevive al remount de SearchResults (la página
 * lo remonta con key={query}). Solo conserva los datos del query VIGENTE:
 * al cambiar la búsqueda se vacía por completo, así la memoria queda
 * acotada a una búsqueda (como máximo, sus tres filtros con paginación).
 */
const searchResultsCache = new Map<string, SearchResults>();

/** Último query normalizado visto por cualquier instancia del hook. */
let lastNormalizedQuery: string | null = null;

/** Clave estable de una entrada: query normalizado + filtro. */
function getCacheKey(
  normalizedQuery: string,
  selectedFilterKey: string,
): string {
  return `${normalizedQuery}::${selectedFilterKey}`;
}

/** Lee una entrada de la caché (undefined si nunca se consultó). */
function readCache(cacheKey: string): SearchResults | undefined {
  return searchResultsCache.get(cacheKey);
}

/** Guarda (o actualiza) la lista acumulada de una consulta. */
function writeCache(cacheKey: string, results: SearchResults): void {
  searchResultsCache.set(cacheKey, results);
}

/** Vacía la caché completa (al cambiar de búsqueda). */
function clearCache(): void {
  searchResultsCache.clear();
}

// Props del hook (contrato pedido en el requerimiento).
interface UseSearchResultsProps {
  /** Texto buscado. */
  query: string;
  /** Clave del filtro seleccionado. */
  selectedFilterKey: string;
  /** Token de la página siguiente; al cambiar se pide la siguiente página. */
  continuationToken?: string;
}

/**
 * Hook que obtiene los resultados de búsqueda desde la API de Pixis
 * (POST /v1/searchResults).
 *
 * SRP: solo orquesta el estado de React y delega la petición HTTP al servicio
 * getSearchResults.
 *
 * - `isLoading` / `error`: indicadores del estado de la petición.
 * - AbortController: cancela la petición anterior cuando cambia el query, el
 *   filtro o el token (evita respuestas obsoletas).
 * - Paginación: un cursor válido acumula resultados en la entrada de caché
 *   de su propia búsqueda y filtro.
 * - `hasLoaded`: indica que ya terminó al menos una petición, para no mostrar
 *   el estado "sin resultados" antes de la primera respuesta.
 * - Caché: una consulta ya pedida (query + filtro) se restaura al momento,
 *   sin fetch; al cambiar de filtro SIN caché se limpia la lista anterior
 *   para que la vista pinte el skeleton en lugar de resultados viejos.
 */
export default function useSearchResults({
  query,
  selectedFilterKey,
  continuationToken,
}: UseSearchResultsProps) {
  const normalizedQuery = query.trim();
  const cacheKey = getCacheKey(normalizedQuery, selectedFilterKey);
  const [searchResults, setSearchResults] = useState<SearchResults>(() => {
    const cached = normalizedQuery === lastNormalizedQuery ? readCache(cacheKey) : undefined;
    return cached ?? INITIAL_SEARCH_RESULTS;
  });
  const [isLoading, setIsLoading] = useState(!!normalizedQuery && searchResults === INITIAL_SEARCH_RESULTS);
  const [error, setError] = useState<Error | null>(null);
  const [hasLoaded, setHasLoaded] = useState(searchResults !== INITIAL_SEARCH_RESULTS);

  useEffect(() => {
    // Cambio de búsqueda → se vacía la caché completa (libera memoria y
    // evita datos obsoletos). Volver a la MISMO query por atrás no la vacía.
    if (normalizedQuery !== lastNormalizedQuery) {
      lastNormalizedQuery = normalizedQuery;
      clearCache();
    }

    // Sin texto de búsqueda no se consulta el endpoint.
    if (!normalizedQuery) {
      setSearchResults(INITIAL_SEARCH_RESULTS);
      setIsLoading(false);
      setError(null);
      setHasLoaded(false);
      return;
    }

    const cached = readCache(cacheKey);
    const previousPage = continuationToken !== undefined && cached?.nextToken === continuationToken
      ? cached
      : undefined;

    // Un cursor ajeno u obsoleto se trata como una apertura del filtro.
    if (cached && !previousPage) {
      setSearchResults(cached);
      setIsLoading(false);
      setError(null);
      setHasLoaded(true);
      return;
    }

    // Fallo (sin caché): primera página de este filtro. Se limpia la lista
    // del filtro anterior ANTES del fetch para que la vista pinte el
    // skeleton mientras responde el endpoint, en vez de mostrar resultados
    // viejos. Al fallar la petición la lista ya está vacía.
    if (!previousPage) {
      setSearchResults(INITIAL_SEARCH_RESULTS);
      setHasLoaded(false);
    }

    setIsLoading(true);
    setError(null);

    const controller = new AbortController();

    async function loadSearchResults() {
      try {
        const data = await getSearchResults({
          query: normalizedQuery,
          selectedFilterKey,
          continuationToken: previousPage?.nextToken,
          signal: controller.signal,
        });

        // Ignora respuestas de peticiones ya canceladas.
        if (controller.signal.aborted) return;

        const merged: SearchResults =
          previousPage
            ? {
                // Página siguiente: se acumula al final de la lista actual.
                contents: [
                  ...previousPage.contents,
                  ...data.contents,
                ],
                nextToken: data.nextToken,
              }
            : // Nueva búsqueda/filtro: se reemplaza la lista.
              data;

        // Caché: guarda lo ya pedido (incluidas las páginas de "Cargar más").
        writeCache(cacheKey, merged);
        setSearchResults(merged);
        setHasLoaded(true);
      } catch (err) {
        // AbortError = petición reemplazada por una más reciente: se ignora.
        if (controller.signal.aborted) return;

        setError(err as Error);
        setHasLoaded(true);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    loadSearchResults();

    return () => {
      controller.abort();
    };
  }, [cacheKey, normalizedQuery, selectedFilterKey, continuationToken]);

  return {
    contents: searchResults.contents,
    nextToken: searchResults.nextToken,
    isLoading,
    error,
    hasLoaded,
  };
}
