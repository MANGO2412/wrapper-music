import {useEffect, useState} from "react";

import type {RelatedPage} from "@/interface/relatedPage";
import {getRelatedPage} from "@/service/relatedPage";

const INITIAL_RELATED_PAGE: RelatedPage = {
    relatedSongs: [],
    relatedAlbums: [],
    relatedArtists: []
};

/**
 * Hook que obtiene el contenido relacionado a un videoId desde la API de
 * Pixis (GET /v1/relationPage/:videoid).
 *
 * SRP: solo orquesta el estado de React y delega la petición HTTP al servicio
 * getRelatedPage.
 */
export default function useRelatedPage({videoid}: {videoid: string}) {
    const [relatedPage, setRelatedPage] = useState<RelatedPage>(INITIAL_RELATED_PAGE);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let isCancelled = false;

        async function loadRelatedPage() {
            setIsLoading(true);
            setError(null);

            try {
                const data = await getRelatedPage({videoid});
                if (!isCancelled) setRelatedPage(data);
            } catch (err) {
                if (!isCancelled) setError(err as Error);
            } finally {
                if (!isCancelled) setIsLoading(false);
            }
        }

        loadRelatedPage();

        return () => {
            isCancelled = true;
        };
    }, [videoid]);

    return {
        ...relatedPage,
        isLoading,
        error
    };
}
