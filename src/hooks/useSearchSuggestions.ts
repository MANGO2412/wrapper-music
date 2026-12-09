import {useEffect, useState} from "react";

import type {SearchSuggestions} from "@/interface/searchSuggestions";
import {getSearchSuggestions} from "@/service/searchSuggestions";

/** Tiempo de espera tras la última tecla antes de consultar al backend. */
const DEBOUNCE_MS = 400;

const INITIAL_SEARCH_SUGGESTIONS: SearchSuggestions = {
    suggestions: []
};

/**
 * Hook que obtiene las sugerencias de búsqueda recomendadas para un query
 * desde la API de Pixis (POST /v1/get_search_suggestions).
 *
 * SRP: solo orquesta el estado de React y delega la petición HTTP al servicio
 * getSearchSuggestions. Aplica debounce para no consultar en cada tecla y
 * cancela las peticiones obsoletas con AbortController.
 */
export default function useSearchSuggestions({searchQuery}: {searchQuery: string}) {
    const [searchSuggestions, setSearchSuggestions] = useState<SearchSuggestions>(INITIAL_SEARCH_SUGGESTIONS);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        const normalizedQuery = searchQuery.trim();

        // Sin texto no hay nada que consultar (el backend rechaza queries vacíos).
        if (!normalizedQuery) {
            setSearchSuggestions(INITIAL_SEARCH_SUGGESTIONS);
            setIsLoading(false);
            setError(null);
            return;
        }

        // El loader se muestra desde que se escribe hasta que llega la respuesta.
        setIsLoading(true);
        setError(null);

        const controller = new AbortController();
        const timeoutId = setTimeout(async () => {
            try {
                const data = await getSearchSuggestions({
                    searchQuery: normalizedQuery,
                    signal: controller.signal
                });

                if (controller.signal.aborted) return;
                setSearchSuggestions(data);
            } catch (err) {
                // AbortError = petición reemplazada por una más reciente: se ignora.
                if (controller.signal.aborted) return;

                setError(err as Error);
                setSearchSuggestions(INITIAL_SEARCH_SUGGESTIONS);
            } finally {
                if (!controller.signal.aborted) setIsLoading(false);
            }
        }, DEBOUNCE_MS);

        return () => {
            clearTimeout(timeoutId);
            controller.abort();
        };
    }, [searchQuery]);

    return {
        ...searchSuggestions,
        isLoading,
        error
    };
}
