/**
 * src/components/catalog/catalog-section.tsx
 * ===========================================================================
 * Sección reutilizable del catálogo: título + riel horizontal de elementos.
 *
 * Responsabilidad (SRP): renderizar el marco de una categoría del catálogo
 * (título + scroll horizontal). No conoce qué elementos se muestran ni cómo
 * se obtienen los datos (DIP: recibe los elementos por children).
 * ===========================================================================
 */

// Tipo de React para el contenido de la sección (items o skeletons).
import type { ReactNode } from "react";
// ScrollArea y su ScrollBar: scroll horizontal con scrollbar personalizado.
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";

// Props de la sección: título visible + contenido de elementos.
interface CatalogSectionHeadingProps {
  /** Título de la categoría (ej. "Selección rápida"). */
  title: string;
  action?: ReactNode;
}

interface CatalogSectionProps extends CatalogSectionHeadingProps {
  /** Elementos de la categoría (items del catálogo o skeletons). */
  children: ReactNode;
}

export function CatalogSectionHeading({ title, action }: CatalogSectionHeadingProps) {
  return (
    <div className="flex items-center gap-2">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {action}
    </div>
  );
}

/**
 * Sección del catálogo con scroll horizontal.
 * Se usa en home.tsx para cada categoría: canciones, álbumes y artistas.
 */
export function CatalogSection({ title, action, children }: CatalogSectionProps) {
  return (
    // <section> con aria-label: landmark accesible nombrado por la categoría.
    // flex-col gap-3: apila el título sobre el riel con separación.
    <section aria-label={title} className="flex flex-col gap-3">
      <CatalogSectionHeading title={title} action={action} />
      {/* ScrollArea: contenedor del scroll horizontal (w-full = ancho completo). */}
      <ScrollArea className="w-full">
        {/* Fila horizontal: los hijos llevan su propio ancho y shrink-0. pb-3
            deja espacio para el scrollbar horizontal debajo de los items. */}
        <div className="flex gap-3 pb-3">
          {/* Items o skeletons de la categoría. */}
          {children}
        </div>
        {/* ScrollBar horizontal: patrón oficial de shadcn para scroll horizontal. */}
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </section>
  );
}
