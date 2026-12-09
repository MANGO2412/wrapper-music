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
export async function getRelatedPage({videoid}: RelatedPageRequest): Promise<RelatedPage> {
    const response = await pixisHttp.get<string>(`relationPage/${videoid}`);

    if (response.status < 200 || response.status >= 300) {
        throw new Error(`Error fetching related page: ${response.status} ${response.statusText}`);
    }

    // Serializer: la respuesta JSON se tipa con la interfaz RelatedPage.
    return JSON.parse(response.data) as RelatedPage;
}
