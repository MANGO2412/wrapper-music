/**
 * src/pages/settings.tsx
 * ===========================================================================
 * Página /settings — Ajustes de la aplicación.
 *
 * Responsabilidad (SRP): representar la pantalla de configuración. Muestra
 * un estado vacío (componente Empty de shadcn) mientras no hay ajustes
 * implementados.
 * ===========================================================================
 */

// Componentes de estado vacío de shadcn (instalados vía CLI).
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
// Icono de ajustes (lucide-react, objeto y no string). Se le añade el alias
// "SettingsIcon" para no chocar con el nombre del componente Settings.
import { Settings as SettingsIcon } from "lucide-react";

/**
 * Página de ajustes. Se sirve en la ruta /settings (ver App.tsx) dentro del
 * layout principal (MainLayout la envuelve con header y navegación).
 */
export default function Settings() {
  return (
    // <main>: landmark de contenido principal (único por documento).
    // flex-1: llena la región central del layout; items/justify-center
    // centran el bloque vacío en pantalla.
    <main className="flex flex-1 flex-col items-center justify-center p-6">
      {/* Empty: estado vacío semántico de shadcn (icono + título + texto). */}
      <Empty>
        {/* EmptyHeader agrupa el medio visual con título y descripción. */}
        <EmptyHeader>
          {/* EmptyMedia variant="icon" dibuja el contenedor redondeado y
              gestiona el tamaño del svg hijo (no se le ponen clases al icono). */}
          <EmptyMedia variant="icon">
            <SettingsIcon />
          </EmptyMedia>
          {/* Título del estado vacío. */}
          <EmptyTitle>Ajustes</EmptyTitle>
          {/* Mensaje orientando al usuario sobre qué podrá configurar. */}
          <EmptyDescription>
            Configura tu experiencia de reproducción y la apariencia de la
            aplicación.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </main>
  );
}
