import type { SongStream } from "@/interface/songStream";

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
    throw new Error(
      `Error fetching song stream: ${response.status} ${response.statusText}`,
    );
  }

  // Serializer: la respuesta JSON se tipa con la interfaz SongStream.
  return JSON.parse(response.data) as SongStream;
}

export async function getSongPlaybackFailure(
  url: URL,
  signal: AbortSignal,
): Promise<"age_restricted" | "transient" | "unavailable"> {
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
      const body: unknown = await response.json();
      if (body && typeof body === "object" && "code" in body && body.code === "SONG_AGE_RESTRICTED") {
        return "age_restricted";
      }
      return "unavailable";
    }
    await response.body?.cancel();
    return response.ok || response.status >= 500 ? "transient" : "unavailable";
  } catch {
    return "transient";
  } finally {
    window.clearTimeout(deadline);
    signal.removeEventListener("abort", abort);
  }
}
