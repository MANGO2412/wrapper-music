import { FAVORITES_ID, customPlaylistRepository } from "@/lib/customPlaylistRepository";
import { addSongToPlaylist } from "./playlistDownloads";

export { FAVORITES_ID };

const repository = customPlaylistRepository;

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

export const customPlaylistService = {
  initialize: repository.initialize,
  list: repository.list,
  get: repository.get,
  getMedia: repository.getMedia,
  addSong: addSongToPlaylist,
  moveSong: repository.moveSong,
  removeSong: repository.removeSong,
  removeFailedDownload: repository.removeFailedDownload,
  delete: repository.delete,

  async create(name: string) {
    const validName = cleanName(name);
    await repository.initialize();
    return saveName(() => repository.create(validName));
  },

  rename(id: string, name: string) {
    return saveName(() => repository.rename(id, cleanName(name)));
  },
};
