/**
 * src/components/catalog/song-item.tsx
 * ===========================================================================
 * Componente de catálogo para una canción (fila compacta estilo lista).
 *
 * Responsabilidad (SRP): renderizar UNA canción con su miniatura, título,
 * artistas y el botón de acciones. La presentación de la fila vive en
 * SongRow, el bottom sheet de opciones en SongOptionsSheet y la reproducción
 * en el contexto global (playSong).
 * ===========================================================================
 */

// Zona de acciones de la fila (ItemActions de shadcn).
import { ItemActions } from "@/components/ui/item";
// Skeleton de shadcn para el estado de carga.
import { Skeleton } from "@/components/ui/skeleton";
// cn: merge de clases (permite sobreescribir el ancho por defecto).
import { cn } from "@/lib/utils";
// Fila visual reutilizable de la canción (miniatura + título + artistas).
import { SongRow } from "@/components/catalog/song-row";
// Bottom sheet con las opciones de la canción (incluye el botón ⋮ trigger).
import { SongOptionsSheet } from "@/components/catalog/song-options-sheet";
// Hook del reproductor global: selecciona y reproduce la canción.
import { usePlayer } from "@/hooks/usePlayer";
// Interfaz Song: contrato de datos de la canción.
import type { Song } from "@/interface/song";

// Props del item: la canción a renderizar.
interface SongItemProps {
  /** Canción a renderizar (miniatura, título, artistas). */
  song: Song;
  useArtistPlaylist?: boolean;
  /**
   * Muestra el botón de opciones (⋮). Se usa `false` cuando la fila se
   * re-renderiza dentro de otro panel (evita acciones anidadas).
   */
  showOptions?: boolean;
  /** Clases extra (p. ej. "w-full" en resultados de búsqueda). */
  className?: string;
}

/**
 * Fila de una canción en el catálogo.
 * Orden del contenido: miniatura → título → artistas → botón ⋮
 * Click en la fila → reproduce (vista global); click en ⋮ → opciones.
 */
export function SongItem({
  song,
  useArtistPlaylist = false,
  showOptions = true,
  className,
}: SongItemProps) {
  // Selección/reproducción global de la canción.
  const { playSong } = usePlayer();

  return (
    <SongRow
      song={song}
      className={className}
      compactText
      // Click en la fila: reproduce esta canción y abre la vista.
      onSelect={() => playSong(song, useArtistPlaylist)}
    >
      {/* El botón ⋮ (y su bottom sheet) solo se monta si showOptions es true. */}
      {showOptions && (
        // stopPropagation: el ⋮ abre solo sus opciones, no reproduce.
        <ItemActions onClick={(event) => event.stopPropagation()}>
          <SongOptionsSheet song={song} allowPin />
        </ItemActions>
      )}
    </SongRow>
  );
}

// Props del skeleton.
interface SongItemSkeletonProps {
  /** Clases extra (p. ej. "w-full" en resultados de búsqueda). */
  className?: string;
}

/**
 * Skeleton de la fila de canción (estado de carga).
 * Replica las mismas dimensiones que SongItem para evitar saltos de layout.
 */
export function SongItemSkeleton({ className }: SongItemSkeletonProps) {
  return (
    // Mismo ancho y estructura base que SongItem (w-64, gap y padding).
    <div
      className={cn(
        "flex w-64 shrink-0 items-center gap-2.5 rounded-lg p-3",
        className,
      )}
    >
      {/* Miniatura en placeholder (40px, igual que ItemMedia variant="image"). */}
      <Skeleton className="size-10 rounded-sm" />
      {/* Texto: dos líneas placeholder (título + artistas). */}
      <div className="flex flex-1 flex-col gap-1.5">
        <Skeleton className="h-3.5 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
      {/* Botón de acciones en placeholder (32px). */}
      <Skeleton className="size-8 rounded-full" />
    </div>
  );
}
