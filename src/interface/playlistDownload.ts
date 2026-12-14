import type { Song } from "@/interface/song";

export type DownloadState =
  | "pending"
  | "preparing"
  | "downloading"
  | "background"
  | "saving"
  | "completed"
  | "cancelled"
  | "failed";

export interface PlaylistDownload {
  videoId: string;
  attemptId: string;
  song: Song;
  playlistIds: string[];
  state: DownloadState;
  percent: number | null;
  requestedAt?: number;
  audioRequestedAt?: number;
  error?: string;
}

export interface StoredPlaylistDownload extends PlaylistDownload {
  thumbnail?: Blob;
}

export function isDownloadActive({ state }: PlaylistDownload) {
  return state !== "completed" && state !== "failed" && state !== "cancelled";
}

export function canCancelDownload(download: PlaylistDownload) {
  return isDownloadActive(download) && download.state !== "saving";
}

export function canRetryDownload({ state }: PlaylistDownload) {
  return state === "failed" || state === "cancelled";
}
