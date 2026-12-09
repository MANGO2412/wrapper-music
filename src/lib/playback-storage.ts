import type { Song } from "@/interface/song";
import type { PlaylistItem } from "@/interface/songPlaylist";

export const PLAYBACK_SESSION_KEY = "pixis:playback-session:v1";
export const PLAYBACK_DEBUG_KEY = "pixis:playback-debug:v1";

export interface PlaybackSnapshot {
  track: Song;
  playlist: PlaylistItem[];
  index: number;
  albumBrowseId: string | null;
  customPlaylistId?: string;
  position: number;
  duration: number;
  looping: boolean;
  finished: boolean;
}

function readLocalPlaybackData(key: string): unknown {
  try {
    const value = window.localStorage.getItem(key);
    return value === null ? null : JSON.parse(value);
  } catch {
    return null;
  }
}

export function writeLocalPlaybackData(key: string, value: PlaybackSnapshot | string[] | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value, (field, data) => (
      field === "url" ? undefined : data
    )));
  } catch {
    // El reproductor sigue disponible si el almacenamiento está bloqueado o lleno.
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isSong(value: unknown): value is Song {
  return isRecord(value) &&
    typeof value.videoId === "string" && value.videoId.length > 0 &&
    typeof value.title === "string" &&
    typeof value.thumbnail === "string" &&
    Array.isArray(value.artist) &&
    value.artist.every((artist: unknown) => isRecord(artist) && typeof artist.name === "string") &&
    (value.album == null || (isRecord(value.album) && typeof value.album.title === "string"));
}

function isPlaylistItem(value: unknown): value is PlaylistItem {
  return isRecord(value) && typeof value.index === "number" &&
    typeof value.params === "string" && typeof value.playlistId === "string" &&
    isSong(value.song);
}

function isPlaybackTime(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function readPlaybackSnapshot(): PlaybackSnapshot | null {
  const value = readLocalPlaybackData(PLAYBACK_SESSION_KEY);
  if (
    !isRecord(value) || !isSong(value.track) ||
    !Array.isArray(value.playlist) || !value.playlist.every(isPlaylistItem) ||
    typeof value.index !== "number" || !Number.isInteger(value.index) ||
    value.index < 0 || value.index >= Math.max(1, value.playlist.length) ||
    (value.albumBrowseId !== null && typeof value.albumBrowseId !== "string") ||
    (value.customPlaylistId !== undefined && typeof value.customPlaylistId !== "string") ||
    !isPlaybackTime(value.position) || !isPlaybackTime(value.duration) ||
    typeof value.looping !== "boolean" || typeof value.finished !== "boolean"
  ) {
    return null;
  }

  return {
    track: value.track,
    playlist: value.playlist,
    index: value.index,
    albumBrowseId: value.albumBrowseId,
    customPlaylistId: value.customPlaylistId,
    position: value.position,
    duration: value.duration,
    looping: value.looping,
    finished: value.finished,
  };
}

export function readPlaybackDebug(): string[] | null {
  if (new URLSearchParams(window.location.search).get("playbackDebug") !== "1") {
    return null;
  }

  const saved = readLocalPlaybackData(PLAYBACK_DEBUG_KEY);
  if (Array.isArray(saved) && saved.every((event) => typeof event === "string")) {
    return saved.slice(-60);
  }

  return [];
}
