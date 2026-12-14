import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";

import type { PlaylistDownload } from "@/interface/playlistDownload";
import { playlistDownloadRepository } from "@/lib/customPlaylistRepository";
import { customPlaylistService, FAVORITES_ID } from "@/service/customPlaylist";

export function usePlaylistCatalog() {
  return usePlaylistQuery(async () => {
    const playlists = await customPlaylistService.list();
    return playlists.sort((a, b) => Number(b.id === FAVORITES_ID) - Number(a.id === FAVORITES_ID)
      || a.created_at.getTime() - b.created_at.getTime());
  });
}

export function usePlaylistQuery<T>(read: () => Promise<T>, key?: string) {
  const result = useLiveQuery(async () => {
    try {
      return { key, data: await read(), error: null };
    } catch {
      return { key, data: undefined, error: "No se pudieron leer las playlists de este dispositivo." };
    }
  }, [key]);
  return result?.key === key ? result : undefined;
}

const noDownloads: PlaylistDownload[] = [];

export function usePlaylistDownloads() {
  return useLiveQuery(() => playlistDownloadRepository.list().catch(() => noDownloads), [], noDownloads);
}

export function usePlaylistThumbnail(videoId: string | undefined) {
  const thumbnail = useLiveQuery(async () => {
    if (!videoId) return undefined;
    const media = await customPlaylistService.getMedia(videoId).catch(() => undefined);
    return { videoId, blob: media?.thumbnail };
  }, [videoId]);
  const blob = thumbnail?.videoId === videoId ? thumbnail?.blob : undefined;
  const [preview, setPreview] = useState<{ blob: Blob; videoId: string; url: string }>();

  useEffect(() => {
    if (!videoId || !blob) return;
    const url = URL.createObjectURL(blob);
    setPreview({ blob, videoId, url });
    return () => URL.revokeObjectURL(url);
  }, [blob, videoId]);

  return preview && preview.videoId === videoId && preview.blob === blob ? preview.url : undefined;
}
