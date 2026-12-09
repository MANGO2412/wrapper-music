/**
 * src/components/layout/app-header.tsx
 * ===========================================================================
 * Header superior de la aplicación (top app bar de Material Design).
 *
 * Responsabilidad (SRP): mostrar la identidad de la aplicación (logo +
 * nombre) y la acción de búsqueda. No renderiza páginas ni la navegación.
 * ===========================================================================
 */

import { Link } from "react-router";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Header de la aplicación.
 * Se renderiza en el tope de MainLayout, visible en todas las páginas
 * principales de la navegación.
 */
export function AppHeader() {
  return (
    // <header>: landmark de encabezado. sticky top-0: permanece visible al
    // hacer scroll (top app bar). z-10: se dibuja por encima del contenido
    // que pasa por debajo. border-b: separador inferior con token de borde.
    <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border bg-background px-4 py-3">
      {/* Bloque de identidad: logo seguido del nombre de la aplicación. */}
      <div className="flex items-center gap-2">
        {/* Logo existente en public/favicon.svg. object-contain conserva la
            proporción original (evita deformar la imagen). alt vacío: el
            nombre "pixisMP2" ya está como texto junto al logo, así que la
            imagen es decorativa y no debe anunciarse dos veces por a11y. */}
        <img src="/favicon.svg" alt="" className="size-8 object-contain" />
        {/* Nombre de la aplicación aprobado en el requerimiento. */}
        <span className="text-lg font-semibold tracking-tight">Wrapper Music</span>
      </div>
      <Button
        nativeButton={false}
        variant="ghost"
        size="icon-lg"
        aria-label="Buscar"
        render={<Link to="/search" />}
      >
        <Search className="size-5" />
      </Button>
    </header>
  );
}
