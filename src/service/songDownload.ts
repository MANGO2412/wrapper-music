import { assertAudioResponse, audioLength, downloadPercent } from "./downloadedAudio";
import { pixisHttp } from "./pixisHttp";
import { visitorDataService } from "./visitorData";

const DEFAULT_THUMBNAIL_URL = "/song_300x300.png";

async function readThumbnail(response: Response): Promise<Blob | undefined> {
  if (response.status !== 200) {
    await response.body?.cancel().catch(() => undefined);
    return;
  }
  const image = await response.blob();
  if (image.size && image.type.startsWith("image/")) return image;
}

export async function downloadThumbnail(thumbnailUrl: string | undefined, signal: AbortSignal): Promise<Blob> {
  const url = thumbnailUrl?.trim() || DEFAULT_THUMBNAIL_URL;
  const options: RequestInit = { signal, credentials: "omit" };
  const large = url.replace("w60-h60", "w300-h300");
  if (large !== url) {
    try {
      const image = await readThumbnail(await fetch(large, options));
      if (image) return image;
    } catch {
      signal.throwIfAborted();
    }
  }

  try {
    signal.throwIfAborted();
    let response = await fetch(url, options);
    if (response.status === 404 && url !== DEFAULT_THUMBNAIL_URL) {
      await response.body?.cancel().catch(() => undefined);
      response = await fetch(DEFAULT_THUMBNAIL_URL, options);
    }
    const image = await readThumbnail(response);
    if (image) return image;
  } catch (error) {
    signal.throwIfAborted();
    throw new Error("No se pudo descargar la miniatura.", { cause: error });
  }
  throw new Error("No se pudo descargar la miniatura.");
}

const downloadErrors: Partial<Record<number, string>> = {
  400: "El identificador de la canción no es válido para descargar audio.",
  411: "La API no recibió los datos de visitante de Pixis. Puedes reintentar.",
  404: "El audio de esta canción no está disponible.",
  502: "El proveedor no pudo entregar el audio. Puedes reintentar.",
  504: "La descarga del audio tardó demasiado. Puedes reintentar.",
};

async function getVisitorData(signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<string>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    void visitorDataService.getOrCreate().then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

export async function downloadAudio(
  videoid: string,
  signal: AbortSignal,
  onStart: () => Promise<void>,
  onProgress: (percent: number) => Promise<void>,
) {
  const visitorData = await getVisitorData(signal);
  signal.throwIfAborted();
  const response = await fetch(pixisHttp.getUri({ url: "song/download" }), {
    method: "POST",
    headers: { "Content-Type": "application/json", visitorData },
    body: JSON.stringify({ videoid, media: "audio" }),
    signal,
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error(downloadErrors[response.status] ?? `No se pudo descargar el audio (HTTP ${response.status}).`);
  }
  assertAudioResponse(response);
  if (!response.body) throw new Error("El audio de esta canción no está disponible.");

  const reader = response.body.getReader();
  const length = audioLength(response);
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let received = 0;
  let percent = 0;
  try {
    await onStart();
    signal.throwIfAborted();
    if (length !== undefined) await onProgress(0);
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(new Uint8Array(value));
      received += value.byteLength;
      if (length === undefined) continue;
      const nextPercent = downloadPercent(received, length);
      if (nextPercent === percent) continue;
      percent = nextPercent;
      await onProgress(percent);
    }
    if (!received || (length !== undefined && length !== received)) {
      throw new Error("La descarga del audio está incompleta.");
    }
    return new Blob(chunks, { type: "audio/mp4" });
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
}
