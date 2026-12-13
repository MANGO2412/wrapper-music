/**
 * src/components/player/playlist-sheet.tsx
 * ===========================================================================
 * Vista de la playlist (radio) del reproductor, en un drawer anidado a
 * pantalla completa.
 *
 * Responsabilidad (SRP): renderizar el header con la pista en reproducción
 * (pausar/reproducir y avanzar) y la lista de canciones de la radio. La
 * reproducción real vive en el contexto global PlayerProvider.
 *
 * Es un drawer NESTED: se monta dentro del DrawerContent del reproductor
 * (play-song.tsx), así que cerrarlo no cierra la vista de reproducción.
 * ===========================================================================
 */

import { useEffect, useRef, type PointerEvent } from "react";
// Iconos del header y del estado vacío (objetos de lucide-react, no strings).
import { ListMusic, Pause, Play, SkipForward } from "lucide-react";

// Button de shadcn: controles del header.
import { Button } from "@/components/ui/button";
// Drawer de shadcn (Base UI): bottom sheet anidado con asa de arrastre.
import { Drawer, DrawerTitle } from "@/components/ui/drawer";
import { PlayerDrawerContent } from "@/components/player/player-drawer-content";
// ScrollArea de shadcn: scrollport de la lista (el scroll vive SOLO aquí).
import { ScrollArea } from "@/components/ui/scroll-area";
// Empty de shadcn: estado sin playlist cargada.
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
// Imagen con caché + reintentos ante 429.
import { CachedImage } from "@/components/cached-image";
// Fila visual reutilizable de la canción (miniatura + título + artistas).
import { SongRow } from "@/components/catalog/song-row";
// Hook de acceso al contexto global del reproductor de audio.
import { usePlayer } from "@/hooks/usePlayer";
import { usePlaylistThumbnail } from "@/hooks/useCustomPlaylists";
import { formatArtistNames } from "@/lib/formatArtistNames";
// cn: clases condicionales (fila activa vs. resto de la lista).
import { cn } from "@/lib/utils";

// Props del drawer: controlado desde play-song.tsx (una opción abierta a la vez).
interface PlaylistSheetProps {
  /** true cuando la vista de lista debe estar abierta. */
  isOpen: boolean;
  /** Cierra la vista (solo el cierre; el reproductor sigue abierto). */
  onClose: () => void;
}

/**
 * Drawer a pantalla completa con la playlist (radio) en reproducción.
 */
export function PlaylistSheet({ isOpen, onClose }: PlaylistSheetProps) {
  const {
    togglePlayPause,
    status,
    nextTrack,
    currentTrack,
    playlist,
    customPlaylistId,
    isCurrentTrackLocal,
    currentPlaylistIndex,
    playPlaylistTrack,
  } = usePlayer();

  // Raíz de la lista: desde aquí se localiza el viewport de ScrollArea.
  const listRootRef = useRef<HTMLDivElement | null>(null);
  // Fila de la pista activa: se centra al cambiar la canción.
  const activeRowRef = useRef<HTMLDivElement | null>(null);
  const activeVideoId = currentTrack?.videoId ?? "";
  const activeIndex = playlist[currentPlaylistIndex]?.song.videoId === activeVideoId
    ? currentPlaylistIndex
    : playlist.findIndex(({ song }) => song.videoId === activeVideoId);
  const localArtwork = usePlaylistThumbnail(isCurrentTrackLocal ? currentTrack?.videoId : undefined);
  const thumbnail = isCurrentTrackLocal ? localArtwork ?? "/song_300x300.png" : currentTrack?.thumbnail;

  useEffect(() => {
    if (!isOpen) return;

    // Scrollport de la lista: el viewport interno de ScrollArea.
    const list = listRootRef.current?.querySelector<HTMLDivElement>(
      '[data-slot="scroll-area-viewport"]',
    );
    const row = activeRowRef.current;
    if (!list || !row) return;

    // Contiene el gesto del scrollport: al llegar al borde de la lista el
    // scroll no se propaga al drawer ni a la ventana.
    list.style.overscrollBehavior = "contain";

    /**
     * Centrado ACOTADO a la lista. A diferencia de `scrollIntoView`, que
     * recorre TODOS los ancestros desplazables (drawer, viewport y página)
     * y rompía el drawer al pulsar las últimas canciones, aquí solo se
     * mueve el scroll de la lista y siempre dentro de sus límites reales.
     */
    const rowRect = row.getBoundingClientRect();
    const listRect = list.getBoundingClientRect();
    const rowOffset = rowRect.top - listRect.top + list.scrollTop;
    const target = rowOffset - (list.clientHeight - row.offsetHeight) / 2;
    const maxScroll = list.scrollHeight - list.clientHeight;

    list.scrollTo({
      top: Math.min(maxScroll, Math.max(0, target)),
      behavior: "smooth",
    });
  }, [isOpen, activeVideoId, activeIndex, playlist.length]);

  /**
   * Cancela el foco por click: la fila es focusable (tabIndex=0) y el foco
   * nativo dispara un reveal scroll que puede desplazar al drawer. El
   * teclado (Enter/Espacio) no se ve afectado.
   */
  function handlePointerDownCapture(event: PointerEvent<HTMLDivElement>) {
    event.preventDefault();
  }

  // Sin pista no hay nada que mostrar.
  if (!currentTrack) return null;

  return (
    // showSwipeHandle: asa de arrastre para cerrar hacia abajo.
    <Drawer
      open={isOpen}
      onOpenChange={(open) => {
        // Solo interesa el cierre (swipe, click en overlay o Escape).
        if (!open) onClose();
      }}
      showSwipeHandle
    >
      <PlayerDrawerContent>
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
          Lista de reproducción de {currentTrack.title}
        </DrawerTitle>

        {/* Header fijo: pista actual + pausar/reproducir + siguiente. */}
        <div className="flex shrink-0 items-center gap-3 border-b border-white/10 p-4">
          <CachedImage
            src={thumbnail}
            alt={currentTrack.title}
            className="size-12 shrink-0 rounded-lg object-cover"
            errorImageUrl="/song_40x40.png"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{currentTrack.title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {formatArtistNames(currentTrack.artist)}
            </p>
          </div>

          {/* Pausar/reproducir la pista actual. */}
          <Button
            variant="ghost"
            size="icon"
            aria-label={status.isPlaying ? "Pausar" : "Reproducir"}
            onClick={togglePlayPause}
          >
            {status.isPlaying ? <Pause className="size-6" /> : <Play className="size-6" />}
          </Button>

          {/* Avanzar a la pista siguiente de la radio. */}
          <Button
            variant="ghost"
            size="icon"
            aria-label="Canción siguiente"
            onClick={nextTrack}
          >
            <SkipForward  className="size-6"/>
          </Button>
        </div>

        {/* Lista de la radio (scroll interno; el header queda fijo). */}
        {playlist.length === 0 ? (
          <Empty className="flex-1 border-none">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ListMusic />
              </EmptyMedia>
              <EmptyTitle>No hay canciones en la lista</EmptyTitle>
              <EmptyDescription>
                La lista se genera al reproducir una canción.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          // Lista de la radio. min-h-0: sin él, el flex item no puede
          // encoger bajo su contenido y el overflow se escaparía al drawer.
          <div
            ref={listRootRef}
            className="flex min-h-0 flex-1"
            onPointerDownCapture={handlePointerDownCapture}
          >
            <ScrollArea className="min-h-0 flex-1">
              <div className="flex flex-col gap-1 p-4 pt-2">
                {playlist.map((item, index) => {
                  const isCurrent = index === activeIndex;

                  return (
                    <div
                      key={`${index}-${item.song.videoId}`}
                      ref={isCurrent ? activeRowRef : undefined}
                      aria-current={isCurrent || undefined}
                    >
                      <SongRow
                        song={item.song}
                        normalizeArtists
                        localArtwork={Boolean(customPlaylistId && !item.queuedManually)}
                        className={cn(
                          // Sin fondo: solo borde inferior. Su color reproduce el
                          // que tenía el bg del variant muted (bg-muted/50).
                          "w-full bg-transparent border-b border-b-muted/50",
                          // Marcador de la pista en reproducción: bg del Badge
                          // anterior (primary) algo más transparente + borde
                          // inferior blanco.
                          isCurrent && "bg-primary/70 border-b-white rounded-none",
                        )}
                        // Reproduce la fila SIN regenerar la radio; si es la
                        // actual, no se reinicia.
                        onSelect={
                          isCurrent ? undefined : () => playPlaylistTrack(index)
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          </div>
        )}
      </PlayerDrawerContent>
    </Drawer>
  );
}
