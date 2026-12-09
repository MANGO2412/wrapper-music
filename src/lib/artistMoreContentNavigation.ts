import {
  isArtistMoreContentRequest,
  type ArtistMoreContentRequest,
  type ArtistMoreContentType,
} from "@/interface/artistMoreContent";

export const ARTIST_MORE_CONTENT_PATH = "/morecontent";

export const ARTIST_MORE_CONTENT_SECTIONS = {
  song: { title: "Canciones", label: "Ver más canciones" },
  album: { title: "Álbumes", label: "Ver más álbumes" },
  singlesAndEps: { title: "Sencillos y EPs", label: "Ver más sencillos y EPs" },
} satisfies Record<ArtistMoreContentType, { title: string; label: string }>;

export function getArtistMoreContentUrl({ type, browseId, params }: ArtistMoreContentRequest) {
  const query = new URLSearchParams({
    data: JSON.stringify({ type, browseId, params }),
  });
  return `${ARTIST_MORE_CONTENT_PATH}?${query}`;
}

export function readArtistMoreContentRequest(data: string | null): ArtistMoreContentRequest | null {
  if (!data) return null;

  try {
    const request: unknown = JSON.parse(data);
    return isArtistMoreContentRequest(request) ? request : null;
  } catch {
    return null;
  }
}
