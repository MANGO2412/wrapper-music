import type { Song } from "@/interface/song";

export function formatArtistNames(artists: Song["artist"]): string {
  return artists
    .flatMap(({ name }) => name.split(","))
    .map((name) => name.trim())
    .filter(Boolean)
    .join(",");
}
