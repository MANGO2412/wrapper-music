/**
 * src/components/cached-image.tsx
 * ===========================================================================
 * Imagen con caché y reintentos ante 429.
 *
 * Responsabilidad (SRP): renderizar la imagen aplicando el fallback de error.
 * Tiene la misma firma que `<img>`, por lo que es un reemplazo directo en
 * cualquier etiqueta img.
 * ===========================================================================
 */

import type { ComponentProps } from "react";

// cn: merge de clases (permite sobreescribir el fondo placeholder).
import { cn } from "@/lib/utils";

// Misma firma que la etiqueta img nativa.
type CachedImageProps = ComponentProps<"img"> & { errorImageUrl?: string };

/**
 * `<img>` que obtiene su src de la caché de imágenes.
 * Mientras carga muestra un bloque `bg-muted` (placeholder del tema).
 */
export function CachedImage({ src, alt, className, errorImageUrl, ...props }: CachedImageProps) {
  // Resuelve la imagen: data URL cacheada o URL original (fallback).
  // const resolvedSrc = useCachedImage(src ?? "", errorImageUrl);

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={(e) => {
        // Si la imagen falla, reemplaza el src por la imagen de error (si existe).
        if (errorImageUrl) {
          (e.target as HTMLImageElement).src = errorImageUrl;
        }
      }}
      className={cn("bg-muted", className)}
      {...props}
    />
  );
}
