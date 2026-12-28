import {useEffect, useState} from "react";

import type {SearchSuggestions} from "@/interface/searchSuggestions";
import {getSearchSuggestions} from "@/service/searchSuggestions";

/** Tiempo de espera tras la última tecla antes de consultar al backend. */
const DEBOUNCE_MS = 400;

const EMPTY_SUGGESTIONS: string[] = [];

interface SuggestionResponse extends SearchSuggestions {
    query: string;
    error: Error | null;
}

/**
 * Hook que obtiene las sugerencias de búsqueda recomendadas para un query
 * desde la API de Pixis (POST /v1/get_search_suggestions).
 *
 * SRP: solo orquesta el estado de React y delega la petición HTTP al servicio
 * getSearchSuggestions. Aplica debounce para no consultar en cada tecla y
 * cancela las peticiones obsoletas con AbortController.
 */
export default function useSearchSuggestions({searchQuery}: {searchQuery: string}) {
    const query = searchQuery.trim();
    const [response, setResponse] = useState<SuggestionResponse | null>(null);

    useEffect(() => {
        if (!query) return;

        const controller = new AbortController();
        const timeoutId = setTimeout(async () => {
            try {
                const data = await getSearchSuggestions({
                    searchQuery: query,
                    signal: controller.signal
                });

                if (controller.signal.aborted) return;
                setResponse({ query, suggestions: data.suggestions, error: null });
            } catch (err) {
                // AbortError = petición reemplazada por una más reciente: se ignora.
                if (controller.signal.aborted) return;

                setResponse({ query, suggestions: EMPTY_SUGGESTIONS, error: err as Error });
            }
        }, DEBOUNCE_MS);

        return () => {
            clearTimeout(timeoutId);
            controller.abort();
        };
    }, [query]);

    const currentResponse = response?.query === query ? response : null;
    return {
        suggestions: currentResponse?.suggestions ?? EMPTY_SUGGESTIONS,
        isLoading: Boolean(query && !currentResponse),
        error: currentResponse?.error ?? null,
    };
}
