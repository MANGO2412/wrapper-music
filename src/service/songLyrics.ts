import type { Lyrics } from "@/interface/lyrics";

import { pixisHttp } from "./pixisHttp";

/** Datos de entrada del endpoint de letras. */
export interface SongLyricsRequest {
  /** Identificador del video de YouTube Music. */
  videoid: string;
}

/**
 * Obtiene la letra de una canción desde la API de Pixis.
 *
 * SRP: esta capa solo se encarga de la comunicación HTTP y de serializar la
 * respuesta con la interfaz Lyrics; no gestiona estado ni UI.
 */
export async function getSongLyrics({
  videoid,
}: SongLyricsRequest): Promise<Lyrics> {
  const response = await pixisHttp.post<string>("song/lyrics", { videoid });

  if (response.status < 200 || response.status >= 300) {
    throw new Error(
      `Error fetching song lyrics: ${response.status} ${response.statusText}`,
    );
  }

  // Serializer: la respuesta JSON se tipa con la interfaz Lyrics.
  return JSON.parse(response.data) as Lyrics;
}
