import { pixisHttp } from "./pixisHttp";

interface SongDownloadRequest {
  videoid: string;
  signal?: AbortSignal;
}

async function requestFile(
  { videoid, signal }: SongDownloadRequest,
  media: "audio" | "thumbnail",
): Promise<Blob> {
  const response = await pixisHttp.post<Blob>(
    "song/download",
    { videoid, media },
    { responseType: "blob", signal },
  );

  if (media === "thumbnail" && response.status === 404) {
    const error: unknown = await response.data.text().then(JSON.parse).catch(() => null);
    if (typeof error === "object" && error !== null &&
        "code" in error && error.code === "SONG_MEDIA_NOT_FOUND") {
      const fallback = await fetch("/song_300x300.png", { signal });
      if (fallback.ok) return fallback.blob();
    }
  }

  const expectedType = media === "audio" ? "audio/mp4" : "image/";
  if (response.status !== 200 || !response.data.size || !response.data.type.startsWith(expectedType)) {
    throw new Error(media === "audio" ? "No se pudo descargar el audio." : "No se pudo descargar la miniatura.");
  }
  return response.data;
}

export async function downloadSongFiles(request: SongDownloadRequest) {
  const controller = new AbortController();
  const download = { ...request, signal: controller.signal };
  try {
    const [audio, thumbnail] = await Promise.all([
      requestFile(download, "audio"),
      requestFile(download, "thumbnail"),
    ]);
    return { audio, thumbnail };
  } finally {
    // Cancela el otro archivo si una de las dos transferencias falla.
    controller.abort();
  }
}
