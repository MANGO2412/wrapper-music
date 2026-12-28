import Dexie, { type Table } from "dexie";

import type { CustomPlaylist, PlaylistMedia } from "@/interface/customPlaylist";
import { canCancelDownload, canRetryDownload, isDownloadActive, type PlaylistDownload, type StoredPlaylistDownload } from "@/interface/playlistDownload";
import type { Song } from "@/interface/song";

export const FAVORITES_ID = "favorites";
const FAVORITES_NAME = "Favoritas";

interface StoredPlaylist extends CustomPlaylist {
  nameKey: string;
}

const VISITOR_DATA_ID = "youtube-music";

interface StoredVisitorData {
  id: typeof VISITOR_DATA_ID;
  value: string;
}

interface SearchHistoryEntry {
  accountId: string;
  key: string;
  text: string;
  searchedAt: number;
}

const SEARCH_HISTORY_LIMIT = 50;

class PlaylistDatabase extends Dexie {
  playlists!: Table<StoredPlaylist, string>;
  media!: Table<PlaylistMedia, string>;
  visitorData!: Table<StoredVisitorData, StoredVisitorData["id"]>;
  downloads!: Table<StoredPlaylistDownload, string>;
  searchistory!: Table<SearchHistoryEntry, [string, string]>;

  constructor() {
    super("pixis-playlists");
    this.version(4).stores({
      playlists: "id, &nameKey",
      media: "videoId",
      visitorData: "id",
      downloads: "videoId, &attemptId, state, *playlistIds",
      searchistory: "[accountId+key], [accountId+searchedAt]",
    });
  }
}

const db = new PlaylistDatabase();

export function normalizeSearchTerm(text: string) {
  return text.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function searchHistoryByRecency(accountId: string) {
  return db.searchistory.where("[accountId+searchedAt]")
    .between([accountId, Dexie.minKey], [accountId, Dexie.maxKey]).reverse();
}

export const searchHistoryRepository = {
  list(accountId: string) {
    return searchHistoryByRecency(accountId).limit(SEARCH_HISTORY_LIMIT).toArray();
  },

  async record(accountId: string, value: string) {
    const text = value.trim();
    const key = normalizeSearchTerm(text);
    if (!key) return;

    await db.transaction("rw", db.searchistory, async () => {
      const latest = await searchHistoryByRecency(accountId).first();
      const searchedAt = Math.max(Date.now(), (latest?.searchedAt ?? 0) + 1);
      await db.searchistory.put({ accountId, key, text, searchedAt });

      const excess = await searchHistoryByRecency(accountId).offset(SEARCH_HISTORY_LIMIT).primaryKeys();
      if (excess.length) await db.searchistory.bulkDelete(excess);
    });
  },
};

export function isYoutubeVisitorData(value: unknown): value is string {
  return typeof value === "string" && /^Cg[ts][\x21-\x7e]+$/.test(value);
}

export const visitorDataRepository = {
  async get() {
    const stored = await db.visitorData.get(VISITOR_DATA_ID);
    return isYoutubeVisitorData(stored?.value) ? stored.value : undefined;
  },

  saveIfMissing(value: string) {
    return db.transaction("rw", db.visitorData, async () => {
      const stored = await db.visitorData.get(VISITOR_DATA_ID);
      if (isYoutubeVisitorData(stored?.value)) return stored.value;
      await db.visitorData.put({ id: VISITOR_DATA_ID, value });
      return value;
    });
  },
};

function newPlaylist(id: string, name: string): StoredPlaylist {
  const now = new Date();
  return { id, name, nameKey: name.trim().toLowerCase(), created_at: now, updated_at: now, contentSong: [] };
}

async function requirePlaylist(id: string): Promise<StoredPlaylist> {
  const playlist = await db.playlists.get(id);
  if (!playlist) throw new Error("La playlist ya no existe.");
  return playlist;
}

async function removeUnusedMedia(videoIds: string[]) {
  const remaining = new Set(
    (await db.playlists.toArray()).flatMap(({ contentSong }) => contentSong.map(({ song }) => song.videoId)),
  );
  const unused = videoIds.filter((videoId) => !remaining.has(videoId));
  await db.media.bulkDelete(unused);
  const jobs = await db.downloads.bulkGet(unused);
  await db.downloads.bulkDelete(jobs.flatMap((job) => job?.state === "completed" ? [job.videoId] : []));
}

function containsSong(playlist: StoredPlaylist, videoId: string) {
  return playlist.contentSong.some((item) => item.song.videoId === videoId);
}

async function appendSong(playlist: StoredPlaylist, song: Song) {
  if (containsSong(playlist, song.videoId)) return;
  const contentSong = [...playlist.contentSong, {
    index: playlist.contentSong.length,
    params: "",
    playlistId: playlist.id,
    song,
  }];
  await db.playlists.put({ ...playlist, contentSong, updated_at: new Date() });
}

async function removeDownloadDestination(job: StoredPlaylistDownload, playlistId: string) {
  if (!job.playlistIds.includes(playlistId)) return;
  const playlistIds = job.playlistIds.filter((id) => id !== playlistId);
  if (playlistIds.length) await db.downloads.put({ ...job, playlistIds });
  else await db.downloads.delete(job.videoId);
}

export const customPlaylistRepository = {
  initialize() {
    return db.transaction("rw", db.playlists, async () => {
      if (!(await db.playlists.get(FAVORITES_ID))) {
        await db.playlists.add(newPlaylist(FAVORITES_ID, FAVORITES_NAME));
      }
    });
  },

  list(): Promise<CustomPlaylist[]> {
    return db.playlists.toArray();
  },

  get(id: string): Promise<CustomPlaylist | undefined> {
    return db.playlists.get(id);
  },

  async create(name: string): Promise<string> {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    return db.playlists.add(newPlaylist(id, name));
  },

  rename(id: string, name: string) {
    return db.transaction("rw", db.playlists, async () => {
      const playlist = await requirePlaylist(id);
      if (id === FAVORITES_ID) throw new Error("Favoritas tiene un nombre fijo.");
      if (playlist.name !== name) {
        await db.playlists.put({ ...playlist, name, nameKey: name.trim().toLowerCase(), updated_at: new Date() });
      }
    });
  },

  delete(id: string) {
    return db.transaction("rw", db.playlists, db.media, db.downloads, async () => {
      if (id === FAVORITES_ID) throw new Error("Favoritas es una playlist permanente.");
      const playlist = await db.playlists.get(id);
      if (!playlist) return;
      await db.playlists.delete(id);
      const jobs = await db.downloads.where("playlistIds").equals(id).toArray();
      for (const job of jobs) await removeDownloadDestination(job, id);
      await removeUnusedMedia(playlist.contentSong.map(({ song }) => song.videoId));
    });
  },

  getMedia(videoId: string) {
    return db.media.get(videoId);
  },

  moveSong(playlistId: string, videoId: string, referenceId: string, placement: "before" | "after") {
    return db.transaction("rw", db.playlists, async () => {
      if (videoId === referenceId) return;
      const playlist = await db.playlists.get(playlistId);
      if (!playlist) return;

      const contentSong = [...playlist.contentSong];
      const from = contentSong.findIndex(({ song }) => song.videoId === videoId);
      if (from < 0) return;
      const [item] = contentSong.splice(from, 1);
      const referenceIndex = contentSong.findIndex(({ song }) => song.videoId === referenceId);
      if (referenceIndex < 0) return;
      const to = referenceIndex + Number(placement === "after");
      if (from === to) return;

      contentSong.splice(to, 0, item);
      await db.playlists.put({
        ...playlist,
        contentSong: contentSong.map((entry, index) => ({ ...entry, index })),
        updated_at: new Date(),
      });
    });
  },

  removeSong(id: string, videoId: string) {
    // Las referencias y los archivos cambian juntos incluso si hay otra pestaña abierta.
    return db.transaction("rw", db.playlists, db.media, db.downloads, async () => {
      const playlist = await requirePlaylist(id);
      const remaining = playlist.contentSong.filter(({ song }) => song.videoId !== videoId);
      if (remaining.length === playlist.contentSong.length) return;
      const contentSong = remaining.map((item, index) => ({ ...item, index }));
      await db.playlists.put({ ...playlist, contentSong, updated_at: new Date() });
      const job = await db.downloads.get(videoId);
      if (job?.state === "completed") await removeDownloadDestination(job, id);
      await removeUnusedMedia([videoId]);
    });
  },

  removeFailedDownload(playlistId: string, attemptId: string) {
    return db.transaction("rw", db.downloads, async () => {
      const job = await db.downloads.where("attemptId").equals(attemptId).first();
      if (job?.state === "failed") await removeDownloadDestination(job, playlistId);
    });
  },
};

export const playlistDownloadRepository = {
  get: (videoId: string) => db.downloads.get(videoId),
  getAttempt: (attemptId: string) => db.downloads.where("attemptId").equals(attemptId).first(),

  list: (): Promise<PlaylistDownload[]> => db.downloads.toArray(),

  async listActiveIds() {
    return db.downloads.where("state").anyOf("pending", "preparing", "downloading", "background", "saving").primaryKeys();
  },

  enqueue(playlistId: string, song: Song, attemptId: string) {
    return db.transaction("rw", db.playlists, db.media, db.downloads, async () => {
      const playlist = await requirePlaylist(playlistId);
      const videoId = song.videoId;
      if (containsSong(playlist, videoId)) return;
      if (await db.media.where("videoId").equals(videoId).firstKey()) {
        await appendSong(playlist, song);
        return;
      }

      const job = await db.downloads.get(videoId);
      const playlistIds = Array.from(new Set([...(job?.playlistIds ?? []), playlistId]));
      if (job && isDownloadActive(job)) {
        if (playlistIds.length !== job.playlistIds.length) await db.downloads.put({ ...job, playlistIds });
        return job.attemptId;
      }

      await db.downloads.put({
        videoId, attemptId, song, playlistIds, state: "pending", percent: null, requestedAt: job?.requestedAt ?? Date.now(),
      });
      return attemptId;
    });
  },

  outcome(playlistId: string, videoId: string) {
    return db.transaction("r", db.playlists, db.downloads, async () => {
      const playlist = await requirePlaylist(playlistId);
      if (containsSong(playlist, videoId)) return { saved: true } as const;
      return { saved: false, job: await db.downloads.get(videoId) } as const;
    });
  },

  update(attemptId: string, changes: Partial<Pick<StoredPlaylistDownload, "state" | "percent" | "error" | "thumbnail" | "audioRequestedAt">>) {
    return db.transaction("rw", db.downloads, async () => {
      const job = await db.downloads.where("attemptId").equals(attemptId).first();
      if (!job || !isDownloadActive(job)) return false;
      await db.downloads.put({ ...job, ...changes });
      return true;
    });
  },

  restart(attemptId: string, nextAttemptId: string) {
    return db.transaction("rw", db.downloads, async () => {
      const job = await db.downloads.where("attemptId").equals(attemptId).first();
      if (!job || !isDownloadActive(job)) return;
      const next: StoredPlaylistDownload = {
        ...job, attemptId: nextAttemptId, state: "pending", percent: null, thumbnail: undefined, audioRequestedAt: undefined,
      };
      await db.downloads.put(next);
      return next;
    });
  },

  cancel(attemptId: string) {
    return db.transaction("rw", db.downloads, async () => {
      const job = await db.downloads.where("attemptId").equals(attemptId).first();
      if (!job || !canCancelDownload(job)) return;
      await db.downloads.put({
        ...job, state: "cancelled", percent: null, error: undefined, thumbnail: undefined, audioRequestedAt: undefined,
      });
      return job.state;
    });
  },

  retry(attemptId: string, nextAttemptId: string) {
    return db.transaction("rw", db.downloads, async () => {
      const job = await db.downloads.where("attemptId").equals(attemptId).first();
      if (!job || !canRetryDownload(job) || !job.playlistIds.length) return;
      await db.downloads.put({
        ...job, attemptId: nextAttemptId, state: "pending", percent: null,
        error: undefined, thumbnail: undefined, audioRequestedAt: undefined,
      });
      return job.videoId;
    });
  },

  progress(attemptId: string, percent: number) {
    return db.transaction("rw", db.downloads, async () => {
      const job = await db.downloads.where("attemptId").equals(attemptId).first();
      if (!job || (job.state !== "downloading" && job.state !== "background") || percent <= (job.percent ?? -1)) return;
      await db.downloads.put({ ...job, percent });
    });
  },

  complete(attemptId: string, audio: Blob, thumbnail: Blob) {
    return db.transaction("rw", db.playlists, db.media, db.downloads, async () => {
      const job = await db.downloads.where("attemptId").equals(attemptId).first();
      if (!job || !isDownloadActive(job)) return;
      const playlists = (await db.playlists.bulkGet(job.playlistIds)).filter((playlist) => playlist !== undefined);
      if (!playlists.length) {
        await db.downloads.delete(job.videoId);
        return;
      }

      if (!(await db.media.where("videoId").equals(job.videoId).firstKey())) await db.media.add({ videoId: job.videoId, audio, thumbnail });
      for (const playlist of playlists) await appendSong(playlist, job.song);
      await db.downloads.put({ ...job, state: "completed", percent: 100, thumbnail: undefined });
    });
  },
};
