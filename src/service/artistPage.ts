import type { Artist } from "@/interface/artist";

import { pixisHttp } from "./pixisHttp";

/** Datos de entrada del endpoint de la página del artista. */
export interface ArtistPageRequest {
  /** Identificador de canal de YouTube Music (browseId). */
  browseId: string;
}

/**
 * Obtiene la página pública de un artista (canciones, álbumes, sencillos,
 * artistas relacionados y descripción) desde la API de Pixis.
 *
 * SRP: esta capa solo se encarga de la comunicación HTTP y de serializar la
 * respuesta con la interfaz Artist; no gestiona estado ni navegación.
 */
export async function getArtistPage({
  browseId,
}: ArtistPageRequest): Promise<Artist> {
  const response = await pixisHttp.post<string>("artist", { browseId });

  if (response.status < 200 || response.status >= 300) {
    throw new Error(
      `Error fetching artist page: ${response.status} ${response.statusText}`,
    );
  }

  // Serializer: la respuesta JSON se tipa con la interfaz Artist.
  return JSON.parse(response.data) as Artist;
}
