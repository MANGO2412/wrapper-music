import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type CachedImageProps = ComponentProps<"img"> & { errorImageUrl?: string };

/** Imagen con carga diferida y una imagen de reserva opcional si falla. */
export function CachedImage({ src, alt, className, errorImageUrl, ...props }: CachedImageProps) {
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={(e) => {
        if (errorImageUrl) {
          (e.target as HTMLImageElement).src = errorImageUrl;
        }
      }}
      className={cn("bg-muted", className)}
      {...props}
    />
  );
}
