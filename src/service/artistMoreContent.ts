import type {
  ArtistMoreContentRequest,
  ArtistMoreContentResult,
} from "@/interface/artistMoreContent";
import type { Album } from "@/interface/album";
import type { Song } from "@/interface/song";
import { pixisHttp } from "./pixisHttp";

export async function getArtistMoreContent(
  { type, browseId, params }: ArtistMoreContentRequest,
  signal: AbortSignal,
): Promise<ArtistMoreContentResult> {
  const response = await pixisHttp.post<string>(
    "artist/morecontent",
    { type, browseId, params },
    { signal },
  );

  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Error fetching more artist content: ${response.status}`);
  }

  const items: unknown = JSON.parse(response.data);
  if (!Array.isArray(items)) {
    throw new Error("Invalid artist content response");
  }

  if (type === "song") return { type, items: items as Song[] };
  return { type, items: items as Album[] };
}
