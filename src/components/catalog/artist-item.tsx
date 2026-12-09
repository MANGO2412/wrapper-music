/**
 * src/components/catalog/artist-item.tsx
 * ===========================================================================
 * Componente de catálogo para un artista (avatar circular + nombre).
 *
 * Responsabilidad (SRP): renderizar UN artista con su miniatura y nombre, y
 * navegar a su página (/artist?id=<browseId>) al hacer click. No sabe de
 * dónde viene la lista (DIP: recibe un Artist por props).
 * ===========================================================================
 */

// useNavigate: redirección a la página del artista (react-router).
import { useNavigate } from "react-router";
// KeyboardEvent: activar la navegación con Enter/Espacio (accesibilidad).
import type { KeyboardEvent } from "react";
// Skeleton de shadcn para el estado de carga.
import { Skeleton } from "@/components/ui/skeleton";
// cn: merge de clases (permite sobreescribir el ancho por defecto).
import { cn } from "@/lib/utils";
// Imagen con caché + reintentos ante 429.
import { CachedImage } from "@/components/cached-image";
// Interfaz Artist: contrato de datos del artista.
import type { Artist } from "@/interface/artist";

// Props del item: el artista a renderizar.
interface ArtistItemProps {
  /** Artista a renderizar (miniatura, nombre). */
  artist: Artist;
  /** Clases extra (p. ej. "w-full" en resultados de búsqueda). */
  className?: string;
}

/**
 * Tarjeta de un artista en el catálogo.
 * Orden del contenido: avatar circular → nombre del artista.
 * Click (o Enter/Espacio) → /artist?id=<browseId>.
 */
export function ArtistItem({ artist, className }: ArtistItemProps) {
  // Navegación de react-router: todos los usos (home, búsqueda, artista)
  // redirigen a la página del artista sin cableado adicional.
  const navigate = useNavigate();

  // Si el artista no tiene browseId, la tarjeta queda no interactiva.
  const isNavigable = Boolean(artist.browseId);

  /**
   * Navega al detalle del artista. encodeURIComponent protege caracteres
   * especiales del browseId en la URL.
   */
  function handleSelect() {
    if (!isNavigable) return;
    navigate(`/artist?id=${encodeURIComponent(artist.browseId)}`);
  }

  /** Enter/Espacio activan la redirección (patrón accesible de SongRow). */
  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleSelect();
    }
  }

  return (
    // article: contenedor semántico de una pieza de contenido (card visual).
    // w-28 centrado: card circular compacta para el riel horizontal.
    // Si es navegable, se vuelve un control accesible (rol botón + teclado).
    <article
      className={cn(
        "flex w-28 shrink-0 flex-col items-center gap-2 text-center",
        className,
        isNavigable && "cursor-pointer",
      )}
      onClick={isNavigable ? handleSelect : undefined}
      role={isNavigable ? "button" : undefined}
      tabIndex={isNavigable ? 0 : undefined}
      onKeyDown={isNavigable ? handleKeyDown : undefined}
    >
      {/* Avatar circular: la forma estándar para artistas en apps de música.
          object-cover: recorta sin deformar (la miniatura puede no ser cuadrada). */}
      <CachedImage
        src={artist.thumbnail}
        alt={artist.name}
        errorImageUrl="/artist_96x96.png"
        className="size-24 rounded-full object-cover"

      />
      {/* Nombre del artista (line-clamp-1 si es largo). */}
      <span className="line-clamp-1 text-sm font-medium">{artist.name}</span>
    </article>
  );
}

// Props del skeleton.
interface ArtistItemSkeletonProps {
  /** Clases extra (p. ej. "w-full" en resultados de búsqueda). */
  className?: string;
}

/**
 * Skeleton de la tarjeta de artista (estado de carga).
 * Replica las mismas dimensiones que ArtistItem para evitar saltos de layout.
 */
export function ArtistItemSkeleton({ className }: ArtistItemSkeletonProps) {
  return (
    // Mismo ancho y estructura que ArtistItem (w-28, centrado).
    <div
      className={cn(
        "flex w-28 shrink-0 flex-col items-center gap-2",
        className,
      )}
    >
      {/* Avatar en placeholder (circular). */}
      <Skeleton className="size-24 rounded-full" />
      {/* Nombre en placeholder. */}
      <Skeleton className="h-3.5 w-4/5" />
    </div>
  );
}
