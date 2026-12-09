import type { AlbumPageResponse } from "@/interface/album";
import { pixisHttp } from "./pixisHttp";

export async function getAlbumPage(
  browseId: string,
  signal?: AbortSignal,
): Promise<AlbumPageResponse | null> {
  const response = await pixisHttp.post<string>("album", { browseId }, {
    signal,
  });

  if (response.status === 404) return null;
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Error fetching album: ${response.status}`);
  }

  const data = JSON.parse(response.data) as AlbumPageResponse;
  return data.albumContent?.title?.trim() ? data : null;
}
