import type { Album } from "@/interface/album";
import type { Song } from "@/interface/song";

export type ArtistMoreContentType = "song" | "album" | "singlesAndEps";

export interface ArtistMoreContentRequest {
  type: ArtistMoreContentType;
  browseId: string;
  params: string;
}

export type ArtistMoreContentResult =
  | { type: "song"; items: Song[] }
  | { type: "album" | "singlesAndEps"; items: Album[] };

export function isArtistMoreContentRequest(
  value: unknown,
): value is ArtistMoreContentRequest {
  if (!value || typeof value !== "object") return false;

  return (
    "type" in value &&
    (value.type === "song" || value.type === "album" || value.type === "singlesAndEps") &&
    "browseId" in value &&
    typeof value.browseId === "string" &&
    Boolean(value.browseId.trim()) &&
    "params" in value &&
    typeof value.params === "string" &&
    Boolean(value.params.trim())
  );
}
