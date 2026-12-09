/**
 * src/components/player/lyrics-sheet.tsx
 * ===========================================================================
 * Vista de la letra de la canción en reproducción, en un drawer anidado a
 * pantalla completa.
 *
 * Responsabilidad (SRP): renderizar la letra (texto plano formateado con sus
 * saltos de línea) y sus estados de carga, error y "no disponible". La letra
 * se obtiene con useSongLyrics y la pista activa del contexto global.
 *
 * Es un drawer NESTED: se monta dentro del DrawerContent del reproductor
 * (play-song.tsx), así que cerrarlo no cierra la vista de reproducción.
 * ===========================================================================
 */

// Drawer de shadcn (Base UI): bottom sheet anidado con asa de arrastre.
import { Drawer, DrawerTitle } from "@/components/ui/drawer";
import { PlayerDrawerContent } from "@/components/player/player-drawer-content";
// Skeleton de shadcn: estado de carga de la letra.
import { Skeleton } from "@/components/ui/skeleton";
// Empty de shadcn: estados sin letra / con error.
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
// Imagen con caché + reintentos ante 429.
import { CachedImage } from "@/components/cached-image";
// Hook de la letra: pide POST /v1/song/lyrics por cada videoid.
import useSongLyrics from "@/hooks/useSongLyrics";
// Hook de acceso al contexto global del reproductor de audio.
import { usePlayer } from "@/hooks/usePlayer";

// Props del drawer: controlado desde play-song.tsx (una opción abierta a la vez).
interface LyricsSheetProps {
  /** true cuando la vista de letra debe estar abierta. */
  isOpen: boolean;
  /** Cierra la vista (solo el cierre; el reproductor sigue abierto). */
  onClose: () => void;
}

/**
 * Drawer a pantalla completa con la letra de la canción en reproducción.
 */
export function LyricsSheet({ isOpen, onClose }: LyricsSheetProps) {
  // Pista activa: define qué letra se pide (se actualiza al cambiar canción).
  const { currentTrack } = usePlayer();
  const { text, isLoading, error } = useSongLyrics({
    videoid: currentTrack?.videoId ?? "",
  });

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
        {currentTrack && (
          <div aria-hidden className="absolute inset-0 -z-10">
            <CachedImage
              src={currentTrack.thumbnail}
              alt=""
              className="size-full scale-125 object-cover blur-3xl"
            />
            <div className="absolute inset-0 bg-black/50" />
          </div>
        )}

        {/* Título accesible (regla del Drawer): oculto visualmente. */}
        <DrawerTitle className="sr-only">
          Letra de {currentTrack?.title ?? "la canción"}
        </DrawerTitle>

        {/* Contenido: carga, letra o estado vacío. */}
        {isLoading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8">
            {/* Skeletons con anchos variables (simulan los versos). */}
            <Skeleton className="h-5 w-3/4 bg-white/20" />
            <Skeleton className="h-5 w-2/3 bg-white/20" />
            <Skeleton className="h-5 w-3/5 bg-white/20" />
            <Skeleton className="h-5 w-2/5 bg-white/20" />
          </div>
        ) : text ? (
          // Letra centrada; whitespace-pre-wrap conserva los saltos del txt.
          // m-auto centra cuando cabe en pantalla y permite scroll si no.
          <div className="flex flex-1 overflow-y-auto p-6">
            <p className="m-auto max-w-md text-center text-xl leading-relaxed font-medium whitespace-pre-wrap">
              {text}
            </p>
          </div>
        ) : (
          <Empty className="flex-1 border-none">
            <EmptyHeader>
              <EmptyTitle>
                {error
                  ? "No se pudo cargar la letra"
                  : "La letra no está disponible"}
              </EmptyTitle>
              <EmptyDescription>
                {error
                  ? "Inténtalo de nuevo más tarde."
                  : "Esta canción no tiene letra en YouTube Music."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </PlayerDrawerContent>
    </Drawer>
  );
}
