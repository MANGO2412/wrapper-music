/**
 * src/components/catalog/song-row.tsx
 * ===========================================================================
 * Fila visual de una canción (miniatura + título + artistas).
 *
 * Responsabilidad (SRP): renderizar SOLO la presentación de la canción dentro
 * de un Item. No tiene acciones ni estado.
 *
 * Se extrajo de song-item.tsx para que lo reutilicen tanto el item del
 * catálogo (SongItem) como el bottom sheet de opciones (SongOptionsSheet),
 * sin duplicar la fila y sin crear una dependencia circular entre ambos.
 * ===========================================================================
 */

// Fila de shadcn (Item + subcomponentes de presentación).
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
// cn: merge de clases (permite sobreescribir el ancho por defecto).
import { cn } from "@/lib/utils";
import { formatArtistNames } from "@/lib/formatArtistNames";
// Imagen con caché + reintentos ante 429.
import { CachedImage } from "@/components/cached-image";
import { usePlaylistThumbnail } from "@/hooks/useCustomPlaylists";
// Interfaz Song: contrato de datos de la canción.
import type { Song } from "@/interface/song";
// Tipos para el slot de contenido y el teclado.
import type { KeyboardEvent, ReactNode } from "react";

// Props de la fila: la canción y un slot opcional al final.
interface SongRowProps {
  /** Canción a renderizar (miniatura, título, artistas). */
  song: Song;
  localArtwork?: boolean;
  compactText?: boolean;
  wrapMetadata?: boolean;
  normalizeArtists?: boolean;
  /** Contenido opcional al final de la fila (p. ej. ItemActions). */
  children?: ReactNode;
  /** Clases extra (p. ej. "w-full" en resultados de búsqueda). */
  className?: string;
  /**
   * Acción al hacer click en la fila (p. ej. abrir el reproductor).
   * Si se provee, la fila se vuelve un control accesible (rol botón + teclado).
   */
  onSelect?: () => void;
}

/**
 * Maneja Enter/Espacio cuando el foco está en la fila.
 * Ignora eventos originados en controles internos (p. ej. el botón ⋮).
 */
function handleRowKeyDown(
  event: KeyboardEvent<HTMLDivElement>,
  onSelect?: () => void,
) {
  if (!onSelect) return;
  if (event.target !== event.currentTarget) return;

  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    onSelect();
  }
}

/**
 * Fila de una canción.
 * Orden del contenido: miniatura → título → artistas → children.
 */
function LocalArtwork({ song }: { song: Song }) {
  const thumbnail = usePlaylistThumbnail(song.videoId);
  return <CachedImage src={thumbnail ?? "/song_40x40.png"} alt={song.title} />;
}

export function SongRow({ song, localArtwork, compactText, wrapMetadata, normalizeArtists, children, className, onSelect }: SongRowProps) {
  const artistNames = compactText || normalizeArtists
    ? formatArtistNames(song.artist)
    : song.artist.map(({ name }) => name).join(", ");

  return (
    // Item variant="muted": fila con fondo sutil. w-64: ancho por defecto para
    // el riel horizontal; className puede sobreescribirlo (w-full). shrink-0:
    // no se comprime dentro de un flex horizontal.
    <Item
      variant="muted"
      className={cn("w-64 shrink-0", (compactText || wrapMetadata) && "flex-nowrap", className, onSelect && "cursor-pointer")}
      // Si hay onSelect, la fila es un control clicable y accesible.
      onClick={onSelect}
      role={onSelect ? "button" : undefined}
      tabIndex={onSelect ? 0 : undefined}
      onKeyDown={
        onSelect ? (event) => handleRowKeyDown(event, onSelect) : undefined
      }
    >
      {/* ItemMedia variant="image": contenedor de miniatura (40px, rounded)
          que gestiona el tamaño del <img> hijo (size-full object-cover). */}
      <ItemMedia variant="image">
        {/* Miniatura cacheada. alt = título para accesibilidad. */}
        {localArtwork ? <LocalArtwork song={song} />
          : <CachedImage src={song.thumbnail} alt={song.title} errorImageUrl="/song_40x40.png" />}
      </ItemMedia>
      {/* ItemContent: columna con título y descripción (flex-1). */}
      <ItemContent className={compactText || wrapMetadata ? "min-w-0" : undefined}>
        <ItemTitle className={cn(compactText && "w-full", wrapMetadata && "line-clamp-none w-full wrap-anywhere")}>
          {compactText ? <span className="block min-w-0 truncate">{song.title}</span> : song.title}
        </ItemTitle>
        <ItemDescription className={wrapMetadata ? "line-clamp-none wrap-anywhere" : undefined}>
          {compactText ? <span className="block truncate">{artistNames}</span> : artistNames}
        </ItemDescription>
      </ItemContent>
      {/* Slot opcional: lo usa SongItem para el botón de opciones. */}
      {children}
    </Item>
  );
}
