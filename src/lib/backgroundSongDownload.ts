export const SONG_DOWNLOAD_WORKER_PROBE = "pixis:background-song-download";
const ATTEMPT_PREFIX = "pixis-song-";

export interface SongFetchRegistration extends EventTarget {
  id: string;
  downloaded: number;
  downloadTotal: number;
  matchAll(): Promise<Array<{ responseReady: Promise<Response> }>>;
  abort(): Promise<boolean>;
}

interface SongBackgroundFetch {
  get(id: string): Promise<SongFetchRegistration | undefined>;
}

export interface SongFetchEvent extends ExtendableEvent {
  registration: SongFetchRegistration;
}

export function newDownloadAttempt() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return ATTEMPT_PREFIX + Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function isSongDownloadAttempt(id: string) {
  return id.startsWith(ATTEMPT_PREFIX);
}

export async function withDownloadLock<T>(videoId: string, work: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request(`pixis-download:${videoId}`, work) : work();
}

export async function getSongBackgroundFetch(): Promise<SongBackgroundFetch | undefined> {
  const registration = await navigator.serviceWorker?.getRegistration();
  const worker = registration?.active;
  const manager = (registration as (ServiceWorkerRegistration & { backgroundFetch?: SongBackgroundFetch }) | undefined)?.backgroundFetch;
  if (!worker || !manager) return;

  // Una instalación anterior de Pixis puede seguir activa durante la actualización de la PWA.
  const supported = await new Promise<boolean>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const timeout = setTimeout(() => finish(false), 1_000);
    function finish(result: boolean) {
      clearTimeout(timeout);
      port1.close();
      resolve(result);
    }
    port1.onmessage = ({ data }) => finish(data === SONG_DOWNLOAD_WORKER_PROBE);
    try {
      worker.postMessage(SONG_DOWNLOAD_WORKER_PROBE, [port2]);
    } catch {
      port2.close();
      finish(false);
    }
  });
  return supported ? manager : undefined;
}
