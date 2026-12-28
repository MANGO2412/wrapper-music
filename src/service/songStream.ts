import type { SongStream } from "@/interface/songStream";
import { URL_API_PIXIS } from "@/lib/initialValue";
import { isTransientPlaybackError, PlaybackHttpError, playbackErrorLabel } from "@/lib/playback-request";

import { pixisHttp } from "./pixisHttp";

/** Datos de entrada del endpoint de stream de audio. */
export interface SongStreamRequest {
  /** Identificador del video de YouTube Music. */
  videoid: string;
  signal?: AbortSignal;
}

/**
 * Obtiene la URL del stream de audio de una canción desde la API de Pixis.
 *
 * SRP: esta capa solo se encarga de la comunicación HTTP y de serializar la
 * respuesta con la interfaz SongStream; no gestiona estado ni audio.
 */
export async function getSongStream({
  videoid,
  signal,
}: SongStreamRequest): Promise<SongStream> {
  const response = await pixisHttp.post<string>(
    "song/streamdata",
    { videoid },
    { signal },
  );

  if (response.status < 200 || response.status >= 300) {
    throw new PlaybackHttpError(response.status);
  }

  // Serializer: la respuesta JSON se tipa con la interfaz SongStream.
  const stream = JSON.parse(response.data) as SongStream;
  if (!import.meta.env.DEV || typeof stream?.url !== "string") return stream;

  const api = new URL(URL_API_PIXIS);
  let audio: URL;
  try {
    audio = new URL(stream.url);
  } catch {
    return stream;
  }
  const path = `${api.pathname.replace(/\/?$/, "/")}song/stream/${videoid}`;
  if (audio.origin !== api.origin || audio.pathname !== path) return stream;

  return { ...stream, url: new URL(`/api/pixis/v1/song/stream/${videoid}${audio.search}`, window.location.origin).href };
}

export async function getSongPlaybackFailure(
  url: URL,
  signal: AbortSignal,
): Promise<{ kind: "age_restricted" | "transient" | "unavailable"; detail: string }> {
  const request = new AbortController();
  const abort = () => request.abort();
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  const deadline = window.setTimeout(abort, 12_000);
  try {
    const response = await fetch(url, {
      headers: { Range: "bytes=0-0" },
      signal: request.signal,
    });
    if (response.status === 404) {
      const body: unknown = await response.json().catch(() => undefined);
      if (body && typeof body === "object" && "code" in body && body.code === "SONG_AGE_RESTRICTED") {
        return { kind: "age_restricted", detail: "HTTP 404" };
      }
      return { kind: "unavailable", detail: "HTTP 404" };
    }
    await response.body?.cancel();
    return {
      kind: response.ok || isTransientPlaybackError(new PlaybackHttpError(response.status)) ? "transient" : "unavailable",
      detail: `HTTP ${response.status}`,
    };
  } catch (error) {
    return { kind: "transient", detail: request.signal.aborted && !signal.aborted ? "TimeoutError" : playbackErrorLabel(error) };
  } finally {
    window.clearTimeout(deadline);
    signal.removeEventListener("abort", abort);
  }
}
