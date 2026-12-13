import type { Song } from "@/interface/song";

/**
 * Elemento de la playlist automática (radio) devuelta por
 * POST /v1/song/playlist.
 */
export interface PlaylistItem {
  /** Posición de la pista dentro de la playlist. */
  index: number;
  /** Parámetros internos de YouTube Music para la pista. */
  params: string;
  /** Identificador de la playlist/radio (RDAMVM...). */
  playlistId: string;
  /** Datos completos de la canción. */
  song: Song;
  /** Pista añadida desde el catálogo a la cola de la sesión. */
  queuedManually?: boolean;
}

/** Respuesta del endpoint de playlist automática. */
export interface SongPlaylist {
  playlist: PlaylistItem[];
}
