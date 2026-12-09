import type { SongPlaylist } from "@/interface/songPlaylist";

import { pixisHttp } from "./pixisHttp";

/** Datos de entrada del endpoint de playlist. */
export interface SongPlaylistRequest {
  videoid: string;
  /** Playlist explícita. Si se omite, el backend genera la radio. */
  playlistId?: string;
}

/**
 * Obtiene la cola de una playlist o la radio automática de la canción.
 *
 * SRP: esta capa solo se encarga de la comunicación HTTP y de serializar la
 * respuesta con la interfaz SongPlaylist; no gestiona estado ni audio.
 */
export async function getSongPlaylist({
  videoid,
  playlistId,
}: SongPlaylistRequest): Promise<SongPlaylist> {
  const response = await pixisHttp.post<string>(
    "song/playlist",
    { videoid, playlistId },
  );

  if (response.status < 200 || response.status >= 300) {
    throw new Error(
      `Error fetching song playlist: ${response.status} ${response.statusText}`,
    );
  }

  // Serializer: la respuesta JSON se tipa con la interfaz SongPlaylist.
  return JSON.parse(response.data) as SongPlaylist;
}
