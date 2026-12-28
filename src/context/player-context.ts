/**
 * src/context/player-context.ts
 * ===========================================================================
 * Contrato y creación del contexto del reproductor de audio.
 *
 * Separado del Provider y del hook para cumplir la regla de Fast Refresh
 * (react-refresh/only-export-components): cada archivo exporta una sola
 * responsabilidad.
 * ===========================================================================
 */

import { createContext } from "react";

import type { PlaylistItem } from "@/interface/songPlaylist";
import type { Song } from "@/interface/song";

/** Estado booleano de la reproducción. */
export interface PlayerStatus {
  /** true al reproducir o al cargar una pista con reproducción solicitada. */
  isPlaying: boolean;
  /** true cuando la canción llegó al final. */
  isFinish: boolean;
  /** true cuando la repetición (loop) está activa. */
  isLooping: boolean;
}

/** Información necesaria para cargar una fuente de audio y el MediaSession. */
export interface AudioSource {
  /** URL del stream de audio. */
  audioSrc: string;
  /** Título para los controles del sistema (MediaSession). */
  audioTitle: string;
  /** Artista para los controles del sistema (MediaSession). */
  audioArtist: string;
  /** Álbum opcional para los controles del sistema (MediaSession). */
  audioAlbum?: string;
  /** Thumbnail para el artwork de los controles del sistema (MediaSession). */
  audioThumbnail?: string;
}

/** Contrato público del contexto (lo que devuelve usePlayer). */
export interface PlayerContextValue {
  /** Reproduce o pausa según el estado actual del audio. */
  togglePlayPause: () => void;
  /** Mueve el audio a un porcentaje del total (valor de 1 a 100). */
  handleProgress: (value: number) => void;
  /** Estado booleano de la reproducción. */
  status: PlayerStatus;
  /** Carga una nueva fuente de audio + metadatos del MediaSession. */
  setAudioSource: (source: AudioSource) => void;
  /** Activa/desactiva la reproducción en bucle. */
  toggleLoop: () => void;
  /** Tiempo actual de reproducción en segundos. */
  currentTime: number;
  /** Duración total de la pista en segundos. */
  duration: number;
  playbackIssue: { videoId: string; ageRestricted: boolean } | null;

  /**
   * Resuelve la URL del stream de una canción con caché (videoId → url):
   * si ya se descargó antes, no repite la petición.
   */
  resolveStreamUrl: (song: Song) => Promise<string>;
  /** Carga la cola de una playlist o la radio de la canción. */
  loadPlaylist: (song: Song, playlistId?: string) => void;
  /**
   * Reproduce una pista por su posición en la cola existente.
   * La usa la vista de playlist al pulsar una fila.
   */
  playPlaylistTrack: (index: number) => void;
  /** Reproduce la pista siguiente de la cola (si existe). */
  nextTrack: () => void;
  /** Reproduce la pista anterior de la radio (o reinicia la actual). */
  previousTrack: () => void;
  /** Pista que se está reproduciendo actualmente. */
  currentTrack: Song | null;
  /** Cola de reproducción completa. */
  playlist: PlaylistItem[];
  currentPlaylistIndex: number;
  albumBrowseId: string | null;
  playAlbum: (browseId: string, songs: Song[], startIndex: number) => void;
  customPlaylistId: string | undefined;
  isCurrentTrackLocal: boolean;
  playCustomPlaylist: (id: string, tracks: PlaylistItem[], startIndex: number) => void;
  stopCustomPlaylist: (id: string) => void;

  /**
   * Selecciona una canción y carga su radio o, si se solicita, su playlist.
   */
  playSong: (song: Song, useArtistPlaylist?: boolean) => void;
  /** Abre la radio y reanuda la canción si ya estaba seleccionada. */
  startRadio: (song: Song) => void;
  /** Añade la canción al final de la cola de reproducción. */
  addToQueue: (song: Song) => void;
  /**
   * Detiene la reproducción y limpia la pista, la cola y la caché.
   */
  stopPlayback: () => void;
  /** true cuando la vista de reproducción a pantalla completa está abierta. */
  isPlayerViewOpen: boolean;
  /** Abre la vista de reproducción a pantalla completa. */
  openPlayerView: () => void;
  /** Cierra la vista de reproducción (el audio sigue sonando). */
  closePlayerView: () => void;
}

// Contexto interno (null = se usó usePlayer fuera del Provider).
export const PlayerContext = createContext<PlayerContextValue | null>(null);

export const PlaybackDebugContext = createContext<readonly string[] | null>(null);
