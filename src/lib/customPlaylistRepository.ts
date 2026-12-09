import Dexie, { type Table } from "dexie";

import type { CustomPlaylist, PlaylistMedia } from "@/interface/customPlaylist";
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

class PlaylistDatabase extends Dexie {
  playlists!: Table<StoredPlaylist, string>;
  media!: Table<PlaylistMedia, string>;
  visitorData!: Table<StoredVisitorData, StoredVisitorData["id"]>;

  constructor() {
    super("pixis-playlists");
    this.version(2).stores({ playlists: "id, &nameKey", media: "videoId", visitorData: "id" });
  }
}

const db = new PlaylistDatabase();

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
  await db.media.bulkDelete(videoIds.filter((videoId) => !remaining.has(videoId)));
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
    return db.transaction("rw", db.playlists, db.media, async () => {
      if (id === FAVORITES_ID) throw new Error("Favoritas es una playlist permanente.");
      const playlist = await db.playlists.get(id);
      if (!playlist) return;
      await db.playlists.delete(id);
      await removeUnusedMedia(playlist.contentSong.map(({ song }) => song.videoId));
    });
  },

  getMedia(videoId: string) {
    return db.media.get(videoId);
  },

  addSong(id: string, song: Song, media: PlaylistMedia) {
    // Ambas escrituras se confirman juntas. La red se resuelve antes de abrir la transacción.
    return db.transaction("rw", db.playlists, db.media, async () => {
      const playlist = await requirePlaylist(id);
      if (playlist.contentSong.some((item) => item.song.videoId === song.videoId)) return;
      if (!(await db.media.where("videoId").equals(song.videoId).count())) await db.media.add(media);
      const contentSong = [...playlist.contentSong, {
        index: playlist.contentSong.length,
        params: "",
        playlistId: id,
        song,
      }];
      await db.playlists.put({ ...playlist, contentSong, updated_at: new Date() });
    });
  },

  removeSong(id: string, videoId: string) {
    // Las referencias y los archivos cambian juntos incluso si hay otra pestaña abierta.
    return db.transaction("rw", db.playlists, db.media, async () => {
      const playlist = await requirePlaylist(id);
      const remaining = playlist.contentSong.filter(({ song }) => song.videoId !== videoId);
      if (remaining.length === playlist.contentSong.length) return;
      const contentSong = remaining.map((item, index) => ({ ...item, index }));
      await db.playlists.put({ ...playlist, contentSong, updated_at: new Date() });
      await removeUnusedMedia([videoId]);
    });
  },
};
