/**
 * src/components/catalog/album-item.tsx
 * ===========================================================================
 * Componente de catálogo para un álbum (tarjeta con portada cuadrada).
 *
 * Responsabilidad (SRP): renderizar UN álbum con su portada, título y año
 * de publicación. No sabe de dónde viene la lista (DIP: recibe un Album).
 * ===========================================================================
 */

// Skeleton de shadcn para el estado de carga.
import { Skeleton } from "@/components/ui/skeleton";
// cn: merge de clases (permite sobreescribir el ancho por defecto).
import { cn } from "@/lib/utils";
// Imagen con caché + reintentos ante 429.
import { CachedImage } from "@/components/cached-image";
// Interfaz Album: contrato de datos del álbum.
import type { Album } from "@/interface/album";
import { Link } from "react-router";

// Props del item: el álbum a renderizar.
interface AlbumItemProps {
  /** Álbum a renderizar (portada, título, año). */
  album: Pick<Album, "browseId" | "title" | "thumbnail"> &
    Partial<Pick<Album, "year" | "subtitle">>;
  /** Clases extra (p. ej. "w-full" en resultados de búsqueda). */
  className?: string;
  navigable?: boolean;
  layout?: "card" | "row";
}

/**
 * Tarjeta de un álbum en el catálogo.
 * Orden del contenido: portada → título → año de publicación.
 */
export function AlbumItem({
  album,
  className,
  navigable = true,
  layout = "card",
}: AlbumItemProps) {
  const isRow = layout === "row";
  const classes = cn(
    "flex shrink-0 gap-2 rounded-card",
    isRow ? "w-full items-center gap-4" : "w-40 flex-col",
    className,
  );
  const content = (
    <>
      <CachedImage
        src={album.thumbnail?.replace("w60-h60","w300-h300")}
        alt=""
        className={cn("aspect-square rounded-card object-cover", isRow ? "size-14 shrink-0" : "w-full")}
        errorImageUrl="/album_160x160.png"
      />
      <span className="flex min-w-0 flex-col gap-1">
        <span className="line-clamp-1 text-sm font-medium">{album.title}</span>
        {(album.subtitle || album.year) && (
          <span className="truncate text-xs text-muted-foreground">{album.subtitle || album.year}</span>
        )}
      </span>
    </>
  );

  if (!navigable || !album.browseId?.trim()) {
    return <article className={classes}>{content}</article>;
  }

  return (
    <Link
      to={`/album?id=${encodeURIComponent(album.browseId)}`}
      state={{ fromAlbumCard: true }}
      className={cn(classes, "hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring")}
    >
      {content}
    </Link>
  );
}

// Props del skeleton.
interface AlbumItemSkeletonProps {
  /** Clases extra (p. ej. "w-full" en resultados de búsqueda). */
  className?: string;
}

/**
 * Skeleton de la tarjeta de álbum (estado de carga).
 * Replica las mismas dimensiones que AlbumItem para evitar saltos de layout.
 */
export function AlbumItemSkeleton({ className }: AlbumItemSkeletonProps) {
  return (
    // Mismo ancho y estructura que AlbumItem (w-40, gap vertical).
    <div className={cn("flex w-40 shrink-0 flex-col gap-2", className)}>
      {/* Portada en placeholder (cuadrada, mismo radio). */}
      <Skeleton className="aspect-square w-full rounded-card" />
      {/* Título en placeholder. */}
      <Skeleton className="h-4 w-4/5" />
      {/* Año en placeholder (más corto). */}
      <Skeleton className="h-3 w-1/2" />
    </div>
  );
}
