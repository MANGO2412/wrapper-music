import type { Song } from "@/interface/song";
import type { Album } from "@/interface/album";
import type { Artist } from "@/interface/artist";

/**
 * Contenido de un resultado de búsqueda.
 * Unión discriminada: el campo `type` decide qué componente lo renderiza.
 * (Mismo contrato que devuelve el endpoint POST /v1/searchResults.)
 */
export type SearchContent =
  | { type: "song"; song: Song }
  | { type: "album"; album: Album }
  | { type: "artist"; artist: Artist }
  | { type: "playlist"; playlist: Album };

/**
 * Página de resultados devuelta por el endpoint.
 * `nextToken` permite pedir la siguiente página (paginación).
 */
export interface SearchResults {
  contents: SearchContent[];
  nextToken?: string;
}
