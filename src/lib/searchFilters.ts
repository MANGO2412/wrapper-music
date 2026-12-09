import {
  albumFillter,
  artistFillter,
  songFillter,
} from "@/lib/initialValue";

/** Claves de filtro del endpoint (mismos valores aprobados en el requerimiento). */
export const SONGS_FILTER = songFillter;
export const ALBUMS_FILTER = albumFillter;
export const ARTISTS_FILTER = artistFillter;

/** Contrato de un filtro de búsqueda. */
export interface SearchFilter {
  /** Texto visible del tab. */
  name: string;
  /** Clave enviada al endpoint como selectedFilterKey. */
  filterKey: string;
}

/**
 * Filtros disponibles (OCP: agregar un filtro = agregar una entrada aquí).
 */
export const SEARCH_FILTERS: readonly SearchFilter[] = [
  { name: "Canciones", filterKey: SONGS_FILTER },
  { name: "Álbumes", filterKey: ALBUMS_FILTER },
  { name: "Artistas", filterKey: ARTISTS_FILTER },
];

/** Filtro por defecto: canciones. */
export const DEFAULT_FILTER_KEY = SONGS_FILTER;
