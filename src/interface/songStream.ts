/**
 * Respuesta del endpoint POST /v1/song/streamdata.
 * `url` puede venir vacía cuando YouTube no entrega formatos reproducibles.
 */
export interface SongStream {
  videoid: string;
  url: string;
}
