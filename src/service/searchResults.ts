import type { SearchResults } from "@/interface/searchResults";

import { pixisHttp } from "./pixisHttp";

/**
 * Datos de entrada del endpoint de resultados de búsqueda.
 */
export interface SearchResultsRequest {
  /** Texto buscado. */
  query: string;
  /** Clave del filtro seleccionado (canciones, álbumes o artistas). */
  selectedFilterKey: string;
  /** Token de la página siguiente (paginación). */
  continuationToken?: string;
  /** Permite abortar la petición cuando cambia el query o el filtro. */
  signal?: AbortSignal;
}

/**
 * Obtiene una página de resultados de búsqueda desde la API de Pixis.
 *
 * SRP: esta capa solo se encarga de la comunicación HTTP y de serializar la
 * respuesta con la interfaz SearchResults; no gestiona estado.
 */
export async function getSearchResults({
  query,
  selectedFilterKey,
  continuationToken,
  signal,
}: SearchResultsRequest): Promise<SearchResults> {
  const response = await pixisHttp.post<string>(
    "searchResults",
    { query, selectedFilterKey, continuationToken },
    { signal },
  );

  if (response.status < 200 || response.status >= 300) {
    throw new Error(
      `Error fetching search results: ${response.status} ${response.statusText}`,
    );
  }

  // Serializer: la respuesta JSON se tipa con la interfaz SearchResults.
  return JSON.parse(response.data) as SearchResults;
}
