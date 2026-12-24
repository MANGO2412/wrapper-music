import type {RelatedPage} from "@/interface/relatedPage";

import {pixisHttp} from "./pixisHttp";

export interface RelatedPageRequest {
    videoid: string;
}

/**
 * Obtiene el contenido relacionado (canciones, álbumes y artistas) de un
 * video desde la API de Pixis.
 *
 * SRP: esta capa solo se encarga de la comunicación HTTP y de serializar la
 * respuesta con la interfaz RelatedPage.
 */
export async function getRelatedPage({videoid}: RelatedPageRequest, signal: AbortSignal): Promise<RelatedPage> {
    const response = await pixisHttp.get<string>(`relationPage/${encodeURIComponent(videoid)}`, {
        signal,
        adapter: "fetch",
        fetchOptions: { cache: "no-store" },
    });

    if (response.status < 200 || response.status >= 300) {
        throw new Error(`Error fetching related page: ${response.status} ${response.statusText}`);
    }

    const catalog = JSON.parse(response.data) as RelatedPage | null;
    if (!catalog || typeof catalog !== "object" || Array.isArray(catalog)) {
        throw new Error("La API devolvió un catálogo no válido.");
    }
    return catalog;
}
