/**
 * src/lib/navigation.ts
 * ===========================================================================
 * Configuración de la navegación principal de la aplicación pixisMP2.
 *
 * Esta es la ÚNICA fuente de verdad de las opciones de navegación: define el
 * contrato de datos (NavItem) y la lista concreta de opciones (NAV_ITEMS).
 *
 * Principios SOLID aplicados:
 * - SRP (Responsabilidad única): este módulo solo define DATOS de navegación;
 *   no renderiza UI ni conoce componentes de presentación.
 * - OCP (Abierto/Cerrado): para agregar una nueva opción basta con añadir una
 *   entrada a NAV_ITEMS; navigation-bar.tsx no necesita modificaciones.
 * - DIP (Inversión de dependencias): la barra de navegación depende de la
 *   abstracción NavItem (contrato), no de implementaciones concretas.
 * ===========================================================================
 */

// Tipo del componente de icono de lucide-react. Se importa con "type" porque
// solo se usa en compilación (verbatimModuleSyntax lo exige explícitamente).
import type { LucideIcon } from "lucide-react";

// Iconos importados como OBJETOS (referencias a componentes de React), nunca
// como strings: así el JSX los renderiza directamente y TypeScript valida que
// cada opción lleve un icono real (regla de iconos del skill shadcn).
import { CircleUserRound, EighthNotes, LibraryBig } from "lucide-react";

/**
 * Contrato de una opción de navegación.
 * Reproduce los campos exactos del requerimiento:
 * labelText → texto visible, icon → icono, page → ruta de destino.
 */
export interface NavItem {
  /** Texto visible de la opción en la barra de navegación. */
  labelText: string;
  /** Componente de icono (objeto de React, no un string). */
  icon: LucideIcon;
  /** Ruta de la página a la que navega la opción. */
  page: string;
}

/**
 * Opciones de la barra de navegación.
 * readonly: la lista es inmutable en runtime (nadie puede mutarla por error).
 * El orden del array = orden visual de izquierda a derecha en la barra.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  // Music → página principal de la aplicación (se sirve en pages/home.tsx).
  { labelText: "Musica", icon: EighthNotes, page: "/home" },
  // Library → biblioteca de canciones (se sirve en pages/library.tsx).
  { labelText: "Libreria", icon: LibraryBig, page: "/library" },
  // Cuenta → sesión del usuario (se sirve en pages/settings.tsx).
  { labelText: "Cuenta", icon: CircleUserRound, page: "/account" },
];
