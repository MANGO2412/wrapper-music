/**
 * src/components/layout/main-layout.tsx
 * ===========================================================================
 * Layout principal de la aplicación.
 *
 * Responsabilidad (SRP): componer la estructura común de las páginas —
 * header arriba, contenido de la ruta activa en el centro (Outlet) y la barra
 * de navegación abajo. Este archivo no define el contenido de ninguna página.
 *
 * Nota: el landmark <main> lo aporta cada página (home.tsx ya renderiza
 * <main>); aquí se usa un <div> como región para no anidar dos elementos
 * <main> (sería HTML inválido dentro de un mismo documento).
 * ===========================================================================
 */

// Outlet: renderiza la página hija que coincide con la ruta actual.
import { Outlet } from "react-router";
// Componentes del layout (composición: cada uno con su responsabilidad).
import { AppHeader } from "@/components/layout/app-header";
import { NavigationBar } from "@/components/layout/navigation-bar";
import { FooterPlayer } from "@/components/player/footer-player";

/**
 * Estructura general: header + página activa + barra de navegación.
 * Se usa como ruta "element" padre en App.tsx (ruta de layout sin path).
 */
export function MainLayout() {
  return (
    // Contenedor raíz: columna con altura mínima = viewport (min-h-svh), para
    // que la barra quede al pie cuando el contenido es más corto que la
    // pantalla. flex-col apila header, región de contenido y navegación.
    <div className="flex min-h-svh flex-col">
      {/* Header fijo arriba (identidad + buscador). */}
      <AppHeader />
      {/* Región central: flex-1 ocupa el espacio restante entre header y
          barra; flex-col permite que las páginas crezcan y centren su
          contenido (por ejemplo, el estado vacío de Empty). */}
      <div className="flex flex-1 flex-col">
        {/* Outlet pinta aquí la página de la ruta activa (home/library/settings). */}
        <Outlet />
      </div>
      <div className="sticky bottom-0 z-40">
        <FooterPlayer placement="above-navigation" />
        <NavigationBar />
      </div>
    </div>
  );
}
