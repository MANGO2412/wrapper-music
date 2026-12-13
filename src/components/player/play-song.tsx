/**
 * src/components/player/play-song.tsx
 * ===========================================================================
 * Vista de reproducción de la canción actual (bottom sheet a pantalla
 * completa).
 *
 * Responsabilidad (SRP): componer la vista del reproductor: portada, título,
 * artistas, progreso y controles. La reproducción real (objeto Audio,
 * MediaSession, loop, seek), la caché de streams y la playlist automática
 * (radio) viven en el contexto global PlayerProvider.
 *
 * Es una vista GLOBAL (se monta una sola vez en App.tsx, fuera de las rutas)
 * controlada por isPlayerViewOpen del contexto.
 * ===========================================================================
 */

import { useEffect, useState, type MouseEvent } from "react";
import { Link } from "react-router";
// Iconos de los controles (objetos de lucide-react, no strings).
import {
  ListMinus,
  MicVocal,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  X
} from "lucide-react";

// Button de shadcn: play/pause principal y controles ghost.
import { Button, buttonVariants } from "@/components/ui/button";
// Drawer de shadcn (Base UI): bottom sheet con asa de arrastre.
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerSwipeHandle,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Item, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item";
import { PlayerDrawerContent } from "@/components/player/player-drawer-content";
// Slider de shadcn: progressbar interactiva.
import { Slider } from "@/components/ui/slider";
// Imagen con caché + reintentos ante 429.
import { CachedImage } from "@/components/cached-image";
// Drawers anidados de la vista de reproducción: playlist y letra.
import { PlaylistSheet } from "@/components/player/playlist-sheet";
import { LyricsSheet } from "@/components/player/lyrics-sheet";
// Hook de acceso al contexto global del reproductor de audio.
import { usePlayer } from "@/hooks/usePlayer";
import { PlaybackNotice } from "@/components/player/playback-notice";
import { usePlaylistThumbnail } from "@/hooks/useCustomPlaylists";
import { FavoriteSongButton } from "@/components/playlists/favorite-song-button";
import { SongOptionsSheet } from "@/components/catalog/song-options-sheet";
import { formatArtistNames } from "@/lib/formatArtistNames";
// Formato de tiempo compartido con el FooterPlayer.
import { formatTime } from "@/lib/formatTime";
// cn: clases condicionales (estados activo/inactivo de los toggles).
import { cn } from "@/lib/utils";

/** Opción abierta del reproductor (una a la vez; null = ninguna). */
type PlayerSheet = "playlist" | "lyrics" | "artists" | null;

const ARTIST_SNAP_POINTS = [0.45, 0.8];
const INITIAL_ARTIST_SNAP_POINT = ARTIST_SNAP_POINTS[0];
const ARTIST_CREDITS_LAYOUT = "h-auto max-w-full wrap-anywhere whitespace-normal text-white/50";

function getArtistPath(browseId: string) {
  return `/artist?id=${encodeURIComponent(browseId)}`;
}

/**
 * Reproductor a pantalla completa de la pista actual.
 */
export function PlaySong() {
  // Estado y métodos del reproductor global + playlist automática.
  const {
    togglePlayPause,
    handleProgress,
    status,
    toggleLoop,
    currentTime,
    duration,
    nextTrack,
    previousTrack,
    currentTrack,
    isCurrentTrackLocal,
    isPlayerViewOpen,
    closePlayerView,
  } = usePlayer();

  const localArtwork = usePlaylistThumbnail(isCurrentTrackLocal ? currentTrack?.videoId : undefined);

  // Solo puede haber un panel anidado abierto a la vez.
  const [openSheet, setOpenSheet] = useState<PlayerSheet>(null);
  const [optionsTrackId, setOptionsTrackId] = useState<string | null>(null);
  const [artistSnapPoint, setArtistSnapPoint] = useState(INITIAL_ARTIST_SNAP_POINT);

  useEffect(() => {
    setOpenSheet((sheet) => sheet === "artists" ? null : sheet);
    setOptionsTrackId(null);
  }, [currentTrack?.videoId, isPlayerViewOpen]);

  // Sin pista actual no hay nada que mostrar.
  if (!currentTrack) return null;
  const thumbnail = isCurrentTrackLocal ? localArtwork ?? "/song_300x300.png" : currentTrack.thumbnail;

  // El contexto maneja el progreso en porcentaje (1-100); la UI lo deriva.
  const progressPercentage =
    duration > 0 ? (currentTime / duration) * 100 : 0;
  const artists = currentTrack.artist
    .map((artist) => ({ ...artist, name: formatArtistNames([artist]) }))
    .filter(({ name }) => name.length > 0);
  const [firstArtist] = artists;
  const artistNames = formatArtistNames(currentTrack.artist);

  function handleArtistNavigation(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
      event.ctrlKey || event.shiftKey || event.altKey) return;

    closePlayerForArtist();
  }

  function closePlayerForArtist() {
    setOpenSheet(null);
    closePlayerView();
  }

  return (
    // showSwipeHandle: asa de arrastre para cerrar hacia abajo.
    <Drawer
      open={isPlayerViewOpen}
      onOpenChange={(open) => {
        // Solo interesa el cierre (swipe, click en overlay o Escape).
        if (!open) closePlayerView();
      }}
      showSwipeHandle
    >
      <PlayerDrawerContent
        keepVisibleBehindDrawer={isPlayerViewOpen && optionsTrackId === currentTrack.videoId}
        headerAction={isPlayerViewOpen && (
          <SongOptionsSheet
            key={currentTrack.videoId}
            song={currentTrack}
            onArtistNavigate={closePlayerForArtist}
            onOptionsOpenChange={(open) => setOptionsTrackId(open ? currentTrack.videoId : null)}
          />
        )}
      >
        {/* Fondo: miniatura desenfocada + overlay oscuro (estilo YouTube Music). */}
        <div aria-hidden className="absolute inset-0 -z-10">
          <CachedImage
            src={thumbnail}
            alt=""
            className="size-full scale-125 object-cover blur-3xl"
          />
          <div className="absolute inset-0 bg-black/50" />
        </div>

        {/* Título accesible (regla del Drawer): oculto visualmente. */}
        <DrawerTitle className="sr-only">
          Reproduciendo {currentTrack.title}
        </DrawerTitle>

        {/* Contenido centrado en el viewport. */}
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-8 p-6">
          {/* Portada grande (cuadrada, con sombra). Se conserva el cambio del
              usuario a mayor resolución (w300-h300). */}
          <CachedImage
            src={isCurrentTrackLocal ? thumbnail : thumbnail.replace("w60-h60", "w300-h300")}
            alt={currentTrack.title}
            className="aspect-square w-full max-w-64 rounded-xl object-cover shadow-2xl"
            errorImageUrl="/song_300x300.png"
          />

          {/* Título y artistas de la pista que suena. */}
          <div className="flex w-full min-w-0 flex-col items-center gap-1 text-center">
            <h2 className="text-xl font-semibold">{currentTrack.title}</h2>
            {artists.length > 1 ? (
              <Drawer
                open={isPlayerViewOpen && openSheet === "artists"}
                onOpenChange={(open) => {
                  if (open) setArtistSnapPoint(INITIAL_ARTIST_SNAP_POINT);
                  setOpenSheet(open ? "artists" : null);
                }}
                snapPoints={ARTIST_SNAP_POINTS}
                snapPoint={artistSnapPoint}
                onSnapPointChange={(point) => {
                  if (typeof point === "number") setArtistSnapPoint(point);
                }}
              >
                <DrawerTrigger
                  render={<Button variant="link" className={ARTIST_CREDITS_LAYOUT} />}
                >
                  {artistNames}
                </DrawerTrigger>
                <DrawerContent className="data-[swipe-axis=y]:[--drawer-content-max-height:100dvh]">
                  <div className="flex min-h-0 flex-col" style={{ height: `${artistSnapPoint * 100}dvh` }}>
                    <DrawerSwipeHandle />
                    <DrawerHeader className="flex-row items-center justify-between pb-2 ">
                      <DrawerTitle>Artistas </DrawerTitle>
                      <DrawerClose render={<Button variant="ghost" size="sm" />}>
                           <X className="size-6" />
                      </DrawerClose>
                    </DrawerHeader>
                    <ItemGroup className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))] ">
                      {artists.map(({ browseId, name }, index) => (
                        <div key={`${browseId}-${name}-${index}`} role="listitem">
                          <Item
                            size="sm"
                            className="border-b-2 border-b-white/50 rounded-none"
                            render={browseId?.trim() ? (
                              <Link to={getArtistPath(browseId)} onClick={handleArtistNavigation} />
                            ) : undefined}
                          >
                            <ItemContent>
                              <ItemTitle>{name}</ItemTitle>
                            </ItemContent>
                          </Item>
                        </div>
                      ))}
                    </ItemGroup>
                  </div>
                </DrawerContent>
              </Drawer>
            ) : firstArtist?.browseId?.trim() ? (
              <Link
                to={getArtistPath(firstArtist.browseId)}
                onClick={handleArtistNavigation}
                className={cn(buttonVariants({ variant: "link" }), ARTIST_CREDITS_LAYOUT)}
              >
                {artistNames}
              </Link>
            ) : artistNames ? (
              <p className="w-full wrap-anywhere text-sm text-muted-foreground">{artistNames}</p>
            ) : null}
          </div>

          <PlaybackNotice />

          {/* Progressbar (1-100) + tiempos reales del audio. */}
          <div className="flex w-full flex-col gap-1">
            <Slider
              value={[progressPercentage]}
              max={100}
              step={1}
              aria-label="Progreso de la canción"
              onValueChange={(value) =>
                // El contexto recibe el valor como porcentaje (1-100).
                handleProgress(Array.isArray(value) ? (value[0] ?? 0) : value)
              }
            />
            <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          {/* Controles: favorito | anterior | play/pause | siguiente | bucle. */}
          <div className="flex items-center justify-center gap-6">
            <FavoriteSongButton key={currentTrack.videoId} song={currentTrack} />

            {/* Pista anterior de la radio (o reinicia la actual). */}
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label="Canción anterior"
              onClick={previousTrack}
            >
              <SkipBack className="size-8" />
            </Button>

            {/* Reproducir/Pausar (botón principal destacado). */}
            <Button
              size="icon-lg"
              aria-label={status.isPlaying ? "Pausar" : "Reproducir"}
              onClick={togglePlayPause}
              className="p-6 rounded-2xl"
            >
              {status.isPlaying ? <Pause className="size-8" /> : <Play className="size-8" />}
            </Button>

            {/* Pista siguiente de la radio. */}
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label="Canción siguiente"
              onClick={nextTrack}
            >
              <SkipForward className="size-8" />
            </Button>

            {/* Bucle (ghost): activo = color primario (estado del contexto). */}
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label="Repetir"
              aria-pressed={status.isLooping}
              onClick={toggleLoop}
            >
              <Repeat className={cn(status.isLooping && "text-primary", "size-8")} />
            </Button>
          </div>

          {/* Opciones de la vista: playlist y letra (drawers anidados). */}
          <div className="flex items-center mt-4 justify-center gap-6">
            {/* Lista de reproducción (ghost): activa = color primario. */}
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label="Lista de reproducción"
              aria-pressed={openSheet === "playlist"}
              onClick={() => setOpenSheet("playlist")}
            >
              <ListMinus
                className={cn(openSheet === "playlist" && "text-primary", "size-8")}
              />
            </Button>

            {/* Letra (ghost): activa = color primario. */}
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label="Letra"
              aria-pressed={openSheet === "lyrics"}
              onClick={() => setOpenSheet("lyrics")}
            >
              <MicVocal
                className={cn(openSheet === "lyrics" && "text-primary", "size-8")}
              />
            </Button>
          </div>
        </div>

        {/* Drawers anidados (dentro del DrawerContent del reproductor):
            cerrar uno de ellos NO cierra la vista de reproducción. */}
        <PlaylistSheet
          isOpen={openSheet === "playlist"}
          onClose={() => setOpenSheet(null)}
        />
        <LyricsSheet
          isOpen={openSheet === "lyrics"}
          onClose={() => setOpenSheet(null)}
        />
      </PlayerDrawerContent>
    </Drawer>
  );
}
