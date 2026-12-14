import { liveQuery } from "dexie";

import { isDownloadActive, type StoredPlaylistDownload } from "@/interface/playlistDownload";
import type { Song } from "@/interface/song";
import { getSongBackgroundFetch, newDownloadAttempt, withDownloadLock, type SongFetchRegistration } from "@/lib/backgroundSongDownload";
import { customPlaylistRepository, playlistDownloadRepository as downloads } from "@/lib/customPlaylistRepository";
import { downloadErrorMessage, downloadPercent } from "./downloadedAudio";
import { downloadAudio, downloadThumbnail } from "./songDownload";

const running = new Map<string, Promise<void>>();
const watching = new Set<string>();
const saveRequests = new Map<string, Promise<void>>();

function watchProgress(registration: SongFetchRegistration) {
  const id = registration.id;
  if (watching.has(id)) return;
  watching.add(id);
  let percent = -1;
  function publish() {
    if (registration.downloadTotal <= 0) return;
    const next = downloadPercent(registration.downloaded, registration.downloadTotal);
    if (next === percent) return;
    percent = next;
    void downloads.progress(id, percent).catch(console.warn);
  }
  registration.addEventListener("progress", publish);
  const subscription = liveQuery(() => downloads.getAttempt(id)).subscribe({
    next(job) {
      if (job?.state === "background") return;
      registration.removeEventListener("progress", publish);
      subscription.unsubscribe();
      watching.delete(id);
    },
  });
  publish();
}

async function transfer(job: StoredPlaylistDownload) {
  const { attemptId, song, videoId } = job;
  const controller = new AbortController();
  const { signal } = controller;
  const subscription = liveQuery(() => downloads.getAttempt(attemptId)).subscribe({
    next(current) {
      if (!current || current.state === "cancelled") controller.abort();
    },
    error(error: unknown) {
      controller.abort(error);
    },
  });
  try {
    if (!await downloads.update(attemptId, { state: "preparing", audioRequestedAt: Date.now() })) return;
    const [audio, thumbnail] = await Promise.all([
      downloadAudio(videoId, signal, async () => {
        if (!await downloads.update(attemptId, { state: "downloading", audioRequestedAt: undefined })) controller.abort();
      }, (percent) => downloads.progress(attemptId, percent)),
      downloadThumbnail(song.thumbnail, signal),
    ]);
    if (!await downloads.update(attemptId, { state: "saving" })) return;
    await downloads.complete(attemptId, audio, thumbnail);
  } catch (error) {
    if (signal.aborted && signal.reason instanceof DOMException && signal.reason.name === "AbortError") return;
    controller.abort();
    await downloads.update(attemptId, {
      state: "failed", thumbnail: undefined, audioRequestedAt: undefined, error: downloadErrorMessage(error),
    });
  } finally {
    subscription.unsubscribe();
    controller.abort();
  }
}

function runDownload(videoId: string, missingBackgroundAttempt?: string) {
  const existing = running.get(videoId);
  if (existing) return existing;
  const request = withDownloadLock(videoId, async () => {
    let job = await downloads.get(videoId);
    if (!job || !isDownloadActive(job)) return;
    if (job.state === "background") {
      const manager = await getSongBackgroundFetch().catch(() => undefined);
      const registration = await manager?.get(job.attemptId).catch(() => undefined);
      if (registration) {
        watchProgress(registration);
        return;
      }
      if (job.attemptId !== missingBackgroundAttempt) {
        // Dale tiempo al evento de finalización de un registro que acaba de desaparecer.
        const id = job.attemptId;
        setTimeout(() => { void runDownload(videoId, id).catch(console.warn); }, 2_000);
        return;
      }
    }
    if (!navigator.onLine) return;
    if (job.state !== "pending") job = await downloads.restart(job.attemptId, newDownloadAttempt());
    if (job) await transfer(job);
  }).finally(() => running.delete(videoId));
  running.set(videoId, request);
  return request;
}

function waitForSave(playlistId: string, videoId: string) {
  return new Promise<void>((resolve, reject) => {
    const subscription = liveQuery(() => downloads.outcome(playlistId, videoId)).subscribe({
      next(result) {
        if (!result.saved && result.job && isDownloadActive(result.job)) return;
        subscription.unsubscribe();
        if (result.saved) resolve();
        else if (result.job?.state === "cancelled") reject(new DOMException("Descarga cancelada.", "AbortError"));
        else {
          const error = new Error(result.job?.error ?? "No se pudo guardar la canción en la playlist.");
          if (result.job?.state === "failed") error.name = "PlaylistDownloadError";
          reject(error);
        }
      },
      error(error: unknown) {
        subscription.unsubscribe();
        reject(error);
      },
    });
  });
}

export function addSongToPlaylist(playlistId: string, song: Song): Promise<void> {
  const key = JSON.stringify([playlistId, song.videoId]);
  const existing = saveRequests.get(key);
  if (existing) return existing;

  const request = (async () => {
    await customPlaylistRepository.initialize();
    const { videoId, title, artist, duration, album } = song;
    const thumbnail = song.thumbnail ?? "";
    const metadata = { videoId, title, artist, thumbnail: thumbnail.startsWith("blob:") ? "" : thumbnail, duration, album };
    const attempt = await downloads.enqueue(playlistId, metadata, newDownloadAttempt());
    if (!attempt) return;
    await runDownload(videoId);
    await waitForSave(playlistId, videoId);
  })().finally(() => saveRequests.delete(key));
  saveRequests.set(key, request);
  return request;
}

export async function resumePlaylistDownloads() {
  const ids = await downloads.listActiveIds();
  await Promise.all(ids.map((videoId) => runDownload(videoId)));
}

export async function retryPlaylistDownload(attemptId: string) {
  const videoId = await downloads.retry(attemptId, newDownloadAttempt());
  if (!videoId) return;
  // El estado de error puede llegar a la interfaz antes de liberar el intento anterior.
  await running.get(videoId)?.catch(() => undefined);
  await runDownload(videoId);
}

export async function cancelPlaylistDownload(attemptId: string) {
  const state = await downloads.cancel(attemptId);
  if (state !== "background") return;
  const manager = await getSongBackgroundFetch();
  const registration = await manager?.get(attemptId);
  await registration?.abort();
}
