import type {SearchSuggestions} from "@/interface/searchSuggestions";

import {pixisHttp} from "./pixisHttp";

export interface SearchSuggestionsRequest {
    searchQuery: string;
    /** Permite abortar la petición cuando el query cambia (búsqueda en tiempo real). */
    signal?: AbortSignal;
}

/**
 * Obtiene las sugerencias de búsqueda recomendadas para un query desde la API
 * de Pixis.
 *
 * SRP: esta capa solo se encarga de la comunicación HTTP y de serializar la
 * respuesta con la interfaz SearchSuggestions.
 */
export async function getSearchSuggestions({searchQuery, signal}: SearchSuggestionsRequest): Promise<SearchSuggestions> {
    const response = await pixisHttp.post<string>(
        "get_search_suggestions",
        {searchQuery},
        {signal},
    );

    if (response.status < 200 || response.status >= 300) {
        throw new Error(`Error fetching search suggestions: ${response.status} ${response.statusText}`);
    }

    // Serializer: la respuesta JSON se tipa con la interfaz SearchSuggestions.
    return JSON.parse(response.data) as SearchSuggestions;
}
