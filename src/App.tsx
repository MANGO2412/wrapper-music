/**
 * src/App.tsx
 * ===========================================================================
 * Definición de rutas de la aplicación (react-router).
 *
 * Responsabilidad (SRP): mapear rutas → páginas. Las tres páginas
 * principales viven dentro de MainLayout (header + barra de navegación);
 * "/" y cualquier ruta desconocida redirigen a /home.
 * ===========================================================================
 */

// Componentes de enrutamiento de react-router v8.
import { Navigate, Outlet, Route, Routes } from "react-router";
import { useEffect } from "react";
import { customPlaylistService } from "@/service/customPlaylist";
// Provider global del reproductor de audio (el audio persiste entre rutas).
import { PlayerProvider } from "./context/player-provider";
// Vista de reproducción global y mini reproductor de rutas sin navegación.
import { PlaySong } from "./components/player/play-song";
import { FooterPlayer } from "./components/player/footer-player";
// Layout común que envuelve las páginas principales (header + navegación).
import { MainLayout } from "./components/layout/main-layout";
// Páginas de la aplicación (cada una con export default).
import Home from "./pages/home";
import Library from "./pages/library";
import CustomPlaylistPage from "./pages/customPlaylist";
import SearchPage from "./pages/search";
import ArtistPage from "./pages/artist";
import AlbumPage from "./pages/album";
import ArtistMoreContentPage from "./pages/morecontent";
import Settings from "./pages/settings";
import { ARTIST_MORE_CONTENT_PATH } from "./lib/artistMoreContentNavigation";

/**
 * Árbol de rutas.
 * - Ruta padre sin path (element={<MainLayout />}) = ruta de layout: pinta el
 *   layout y, vía <Outlet />, la página hija que coincida con la URL.
 * - Navigate con replace evita dejar entradas inútiles en el historial.
 */
export default function App() {
  useEffect(() => {
    void customPlaylistService.initialize().catch((error) => {
      console.error("No se pudieron inicializar las playlists locales.", error);
    });
  }, []);

  return (
    // PlayerProvider: el objeto Audio vive fuera de las rutas, por lo que la
    // música sigue sonando aunque se cierre el drawer o se navegue.
    <PlayerProvider>
      <Routes>
        {/* Páginas principales envueltas en el layout común. */}
        <Route element={<MainLayout />}>
          {/* /home: página Music (destino de la opción "Music" de la barra). */}
          <Route path="/home" element={<Home />} />
          {/* /library: página Library (biblioteca). */}
          <Route path="/library" element={<Library />} />
          {/* /settings: página Settings (ajustes). */}
          <Route path="/settings" element={<Settings />} />
        </Route>

        <Route element={
          <>
            <Outlet />
            <FooterPlayer placement="viewport" />
          </>
        }>
          <Route path="/library/playlist/:id" element={<CustomPlaylistPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/artist" element={<ArtistPage />} />
          <Route path="/album" element={<AlbumPage />} />
          <Route path={ARTIST_MORE_CONTENT_PATH} element={<ArtistMoreContentPage />} />
        </Route>
        {/* "/" redirige a /home (la opción Music es la página por defecto). */}
        <Route path="/" element={<Navigate to="/home" replace />} />
        {/* Cualquier ruta desconocida cae en /home en lugar de pantalla vacía. */}
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
      {/* Vista de reproducción global (se abre al seleccionar una canción). */}
      <PlaySong />
    </PlayerProvider>
  );
}
