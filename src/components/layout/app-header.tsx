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

export function AppBrand() {
  return (
    <div className="flex items-center gap-2">
      <img src="/favicon.svg" alt="" className="size-8 object-contain" />
      <span className="text-lg font-semibold tracking-tight">Wrapper Music</span>
    </div>
  );
}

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
    <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border bg-background px-4 py-3 lg:justify-end">
      <div className="lg:hidden">
        <AppBrand />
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
