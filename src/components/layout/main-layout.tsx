/**
 * src/components/layout/main-layout.tsx
 * ===========================================================================
 * Layout principal de la aplicación.
 *
 * Responsabilidad (SRP): componer la estructura común de las páginas —
 * encabezado, contenido de la ruta activa y navegación adaptable al viewport.
 *
 * Nota: el landmark <main> lo aporta cada página (home.tsx ya renderiza
 * <main>); aquí se usa un <div> como región para no anidar dos elementos
 * <main> (sería HTML inválido dentro de un mismo documento).
 * ===========================================================================
 */

import { matchPath, NavLink, Outlet, useLocation } from "react-router";
import { AppBrand, AppHeader } from "@/components/layout/app-header";
import { NavigationBar } from "@/components/layout/navigation-bar";
import { FooterPlayer } from "@/components/player/footer-player";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@/components/ui/sidebar";
import { NAV_ITEMS } from "@/lib/navigation";

export function MainLayout() {
  const { pathname } = useLocation();

  return (
    <SidebarProvider className="grid grid-rows-[1fr_auto] lg:grid-cols-[auto_minmax(0,1fr)]" enableKeyboardShortcut={false}>
      <Sidebar
        collapsible="none"
        className="hidden border-r border-sidebar-border lg:sticky lg:top-0 lg:flex lg:h-auto lg:max-h-svh"
      >
        <SidebarHeader className="px-4 py-3">
          <AppBrand />
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <nav aria-label="Navegación principal">
                <SidebarMenu>
                  {NAV_ITEMS.map((item) => (
                    <SidebarMenuItem key={item.page}>
                      <SidebarMenuButton
                        isActive={matchPath({ path: item.page, end: false }, pathname) !== null}
                        render={<NavLink to={item.page} />}
                      >
                        <item.icon aria-hidden="true" />
                        <span>{item.labelText}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </nav>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
      <div className="flex min-w-0 flex-col">
        <AppHeader />
        <div className="flex flex-1 flex-col">
          <Outlet />
        </div>
      </div>
      <div className="sticky bottom-0 z-40 lg:col-span-2">
        <FooterPlayer placement="above-navigation" />
        <div className="lg:hidden">
          <NavigationBar />
        </div>
      </div>
    </SidebarProvider>
  );
}
