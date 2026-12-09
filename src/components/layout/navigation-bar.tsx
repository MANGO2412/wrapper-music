/**
 * src/components/layout/navigation-bar.tsx
 * ===========================================================================
 * Barra de navegación inferior estilo Material Design 3 ("navigation bar").
 *
 * Responsabilidad (SRP): renderizar la navegación principal de la aplicación
 * a partir de la configuración NAV_ITEMS. No conoce el contenido de las
 * páginas ni del header.
 *
 * Comportamiento Material Design 3:
 * - Cada destino muestra icono (24dp) sobre etiqueta (12sp).
 * - La opción activa resalta con un "pill" (contenedor redondeado) detrás del
 *   icono usando el token PIXIS --primary-soft, con icono y etiqueta en
 *   --primary. Las inactivas usan texto atenuado (muted-foreground).
 * - El pill conserva su tamaño en estado inactivo (bg-transparent) para que
 *   el layout no salte al cambiar de opción.
 *
 * Accesibilidad:
 * - NavLink agrega automáticamente aria-current="page" a la opción activa
 *   (marcado semántico de "página actual", además del resaltado visual).
 * - El <nav> lleva aria-label para identificarlo en lectores de pantalla.
 * ===========================================================================
 */

// NavLink: enlace de react-router que conoce la ruta activa (isActive) y
// actualiza la URL sin recargar la página.
import { NavLink } from "react-router";
// cn: une clases condicionales de forma segura (evita ternarios manuales).
import { cn } from "@/lib/utils";
// Configuración única de las opciones de navegación (fuente de verdad).
import { NAV_ITEMS } from "@/lib/navigation";

/**
 * Barra de navegación inferior.
 * Se renderiza en el contenedor inferior de MainLayout y está presente en las
 * páginas principales de la navegación.
 */
export function NavigationBar() {
  return (
    // <nav>: landmark de navegación; aria-label lo identifica para a11y.
    // pb-[env(safe-area-inset-bottom)]: respeta el área segura en móviles/PWA.
    // border-t: separa la barra del contenido con el borde del sistema.
    <nav
      aria-label="Navegación principal"
      className="border-t border-border bg-card pb-[env(safe-area-inset-bottom)]"
    >
      {/* Lista semántica: cada destino es un <li> con su enlace. */}
      {/* grid grid-cols-3: reparte las 3 opciones en columnas de igual ancho. */}
      <ul className="grid grid-cols-3">
        {/* Map sobre la configuración: añadir una opción = tocar NAV_ITEMS. */}
        {NAV_ITEMS.map((item) => (
          // key: identificador estable para el reconciliador de React.
          <li key={item.page}>
            {/* NavLink resuelve isActive según la ruta actual de la URL. */}
            {/* className con callback: colorea el bloque según activo/inactivo. */}
            <NavLink
              to={item.page}
              className={({ isActive }) =>
                cn(
                  // Estructura flex vertical centrada + espaciado del item.
                  "flex flex-col items-center gap-1 py-2 transition-colors",
                  // Color heredado por icono y etiqueta (currentColor en svg).
                  isActive ? "text-primary" : "text-muted-foreground",
                )
              }
            >
              {/* children con callback: renderiza pill + icono + etiqueta. */}
              {({ isActive }) => (
                <>
                  {/* Pill MD3: 64×32dp (min-w-16 × h-8) tras el icono. */}
                  {/* bg-primary-soft solo en activo; transparente en inactivo
                      para mantener el mismo espacio (sin saltos de layout). */}
                  {/* El selector aplica size-6 (24dp) al svg hijo sin poner
                      clases de tamaño en el icono (regla de iconos shadcn). */}
                  <span
                    className={cn(
                      "flex h-8 min-w-16 items-center justify-center rounded-full transition-colors [&_svg:not([class*='size-'])]:size-6",
                      isActive ? "bg-primary-soft" : "bg-transparent",
                    )}
                  >
                    {/* Icono del item: se renderiza como componente (objeto). */}
                    <item.icon />
                  </span>
                  {/* Etiqueta: 12sp; peso medium solo cuando está activa (MD3). */}
                  <span className={cn("text-xs", isActive && "font-medium")}>
                    {/* Texto visible de la opción (labelText del contrato). */}
                    {item.labelText}
                  </span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
