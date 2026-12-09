/**
 * src/interface/lyrics.ts
 * ===========================================================================
 * Contrato de datos de la letra de una canción (POST /v1/song/lyrics).
 * ===========================================================================
 */

/** Respuesta del endpoint de letras de la API de Pixis. */
export interface Lyrics {
  /** Texto de la letra con sus saltos de línea originales. */
  text: string;
}
