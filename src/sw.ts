/// <reference lib="webworker" />

import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute, type PrecacheEntry } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";

import { isSongDownloadAttempt, SONG_DOWNLOAD_WORKER_PROBE, withDownloadLock, type SongFetchEvent } from "@/lib/backgroundSongDownload";
import { playlistDownloadRepository as downloads } from "@/lib/customPlaylistRepository";
import { downloadErrorMessage, readDownloadedAudio } from "@/service/downloadedAudio";

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<PrecacheEntry | string> };

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
clientsClaim();
if (import.meta.env.PROD) {
  registerRoute(new NavigationRoute(createHandlerBoundToURL("index.html"), { denylist: [/^\/api(?:[/?]|$)/] }));
}

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") void self.skipWaiting();
  if (event.data === SONG_DOWNLOAD_WORKER_PROBE) event.ports[0]?.postMessage(SONG_DOWNLOAD_WORKER_PROBE);
});

async function saveBackgroundDownload(registration: SongFetchEvent["registration"]) {
  const attemptId = registration.id;
  const job = await downloads.getAttempt(attemptId);
  if (job?.state !== "background" || !job.thumbnail) return;
  const thumbnail = job.thumbnail;

  await withDownloadLock(job.videoId, async () => {
    try {
      if (!await downloads.update(attemptId, { state: "saving" })) return;
      const [record] = await registration.matchAll();
      if (!record) throw new Error("No se pudo recuperar la descarga en segundo plano.");
      const audio = await readDownloadedAudio(await record.responseReady);
      await downloads.complete(attemptId, audio, thumbnail);
    } catch (error) {
      await failBackgroundDownload(attemptId, downloadErrorMessage(error));
    }
  });
}

async function failBackgroundDownload(attemptId: string, error: string) {
  await downloads.update(attemptId, { state: "failed", error, thumbnail: undefined });
}

self.addEventListener("backgroundfetchsuccess", (event: Event) => {
  const download = event as SongFetchEvent;
  if (isSongDownloadAttempt(download.registration.id)) download.waitUntil(saveBackgroundDownload(download.registration));
});

function onBackgroundFailure(event: Event) {
  const download = event as SongFetchEvent;
  if (!isSongDownloadAttempt(download.registration.id)) return;
  const attemptId = download.registration.id;
  download.waitUntil(event.type === "backgroundfetchabort"
    ? downloads.cancel(attemptId)
    : failBackgroundDownload(attemptId, "No se pudo completar la descarga en segundo plano."));
}

self.addEventListener("backgroundfetchfail", onBackgroundFailure);
self.addEventListener("backgroundfetchabort", onBackgroundFailure);
