import type { PlaylistMedia } from "@/interface/customPlaylist";
import type { Song } from "@/interface/song";
import { FAVORITES_ID, customPlaylistRepository } from "@/lib/customPlaylistRepository";
import { downloadSongFiles } from "@/service/songDownload";

export { FAVORITES_ID };

interface DownloadStatus {
  playlistId: string;
  song: Song;
  state: "downloading" | "failed";
  error?: string;
}

const repository = customPlaylistRepository;
const downloadsInFlight = new Map<string, { data: Promise<PlaylistMedia>; saves: number }>();
const saveRequests = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
let downloadStatuses: DownloadStatus[] = [];

function setDownloadStatus(playlistId: string, videoId: string, status?: DownloadStatus) {
  downloadStatuses = downloadStatuses.filter((download) =>
    download.playlistId !== playlistId || download.song.videoId !== videoId,
  );
  if (status) downloadStatuses.push(status);
  listeners.forEach((listener) => listener());
}

async function downloadMedia(song: Song): Promise<PlaylistMedia> {
  const { videoId } = song;
  const stored = await repository.getMedia(videoId);
  if (stored) return stored;
  const files = await downloadSongFiles({ videoid: videoId });
  return { videoId, ...files };
}

async function saveSong(playlistId: string, song: Song) {
  const { videoId } = song;
  const transfer = downloadsInFlight.get(videoId) ?? { data: downloadMedia(song), saves: 0 };
  downloadsInFlight.set(videoId, transfer);
  transfer.saves++;
  try {
    await repository.addSong(playlistId, song, await transfer.data);
  } finally {
    // Comparte la descarga hasta que todas las solicitudes hayan confirmado el guardado.
    if (--transfer.saves === 0) downloadsInFlight.delete(videoId);
  }
}

function cleanName(name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Ingresa un nombre para la playlist.");
  return trimmed;
}

async function saveName<T>(save: () => Promise<T>) {
  try {
    return await save();
  } catch (error) {
    if (error instanceof Error && error.name === "ConstraintError") {
      throw new Error("Ya existe una playlist con ese nombre.");
    }
    throw error;
  }
}

function addSong(playlistId: string, song: Song): Promise<void> {
  const key = JSON.stringify([playlistId, song.videoId]);
  const existing = saveRequests.get(key);
  if (existing) return existing;

  const request = (async () => {
    await repository.initialize();
    const playlist = await repository.get(playlistId);
    if (!playlist) throw new Error("La playlist ya no existe.");
    if (playlist.contentSong.some((item) => item.song.videoId === song.videoId)) {
      setDownloadStatus(playlistId, song.videoId);
      return;
    }

    const { videoId, title, artist, thumbnail, duration, album } = song;
    // Los metadatos son serializables. Las URLs temporales se crean al renderizar o reproducir.
    const thumbnailUrl = thumbnail ?? "";
    const metadata = { videoId, title, artist, thumbnail: thumbnailUrl.startsWith("blob:") ? "" : thumbnailUrl, duration, album };
    setDownloadStatus(playlistId, videoId, { playlistId, song: metadata, state: "downloading" });
    try {
      await saveSong(playlistId, metadata);
      setDownloadStatus(playlistId, videoId);
    } catch (error) {
      const message = error instanceof Error && error.name === "QuotaExceededError"
        ? "No hay suficiente espacio para guardar la canción."
        : "No se pudieron guardar el audio y la miniatura.";
      setDownloadStatus(playlistId, videoId, { playlistId, song: metadata, state: "failed", error: message });
      throw new Error(message, { cause: error });
    }
  })().finally(() => saveRequests.delete(key));
  saveRequests.set(key, request);
  return request;
}

export const customPlaylistService = {
  initialize: repository.initialize,
  list: repository.list,
  get: repository.get,
  getMedia: repository.getMedia,
  addSong,
  removeSong: repository.removeSong,
  delete: repository.delete,

  async create(name: string) {
    const validName = cleanName(name);
    await repository.initialize();
    return saveName(() => repository.create(validName));
  },

  rename(id: string, name: string) {
    return saveName(() => repository.rename(id, cleanName(name)));
  },

  subscribeToDownloads(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },

  getDownloads() {
    return downloadStatuses;
  },
};
