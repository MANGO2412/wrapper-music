/**
 * src/components/player/footer-player.tsx
 * ===========================================================================
 * Mini reproductor persistente (FooterPlayer).
 *
 * Responsabilidad (SRP): mostrar la pista actual cuando la vista de
 * reproducción está cerrada, con controles básicos, tiempos y una barra de
 * progreso como borde superior. No gestiona audio: todo vive en el contexto.
 *
 * El layout de la ruta elige dónde anclarlo.
 * ===========================================================================
 */

import { useEffect, useState } from "react";
// Iconos de los controles (objetos de lucide-react, no strings).
import { Pause, Play, SkipBack, SkipForward, X } from "lucide-react";

// Button de shadcn (variante ghost para los controles).
import { Button } from "@/components/ui/button";
// Imagen con caché + reintentos ante 429.
import { CachedImage } from "@/components/cached-image";
// Hook de acceso al contexto global del reproductor de audio.
import { usePlayer } from "@/hooks/usePlayer";
import { PlaybackNotice } from "@/components/player/playback-notice";
import { usePlaylistThumbnail } from "@/hooks/useCustomPlaylists";
import { formatArtistNames } from "@/lib/formatArtistNames";
// Formato de tiempo compartido con la vista fullscreen.
import { formatTime } from "@/lib/formatTime";
// cn: clases condicionales (visibilidad y posición).
import { cn } from "@/lib/utils";
// Interfaz Song: contrato de datos de la canción.
import type { Song } from "@/interface/song";

/**
 * FooterPlayer: rectángulo de ancho completo con la pista actual.
 */
export function FooterPlayer({ placement }: { placement: "above-navigation" | "viewport" }) {
  const {
    currentTrack,
    isCurrentTrackLocal,
    isPlayerViewOpen,
    status,
    currentTime,
    duration,
    togglePlayPause,
    nextTrack,
    previousTrack,
    stopPlayback,
    openPlayerView,
  } = usePlayer();

  // Conserva la última pista para que la animación de salida tenga contenido
  // (al detener, currentTrack pasa a null antes de la transición).
  const [lastTrack, setLastTrack] = useState<Song | null>(null);
  useEffect(() => {
    if (currentTrack) setLastTrack(currentTrack);
  }, [currentTrack]);

  const track = currentTrack ?? lastTrack;
  const localArtwork = usePlaylistThumbnail(isCurrentTrackLocal ? track?.videoId : undefined);

  // Sin pista (primera carga) no hay nada que renderizar.
  if (!track) return null;

  // Visible solo con pista activa y la vista fullscreen cerrada.
  const visible = currentTrack !== null && !isPlayerViewOpen;

  // Porcentaje del progreso, acotado a 0-100.
  const progressPercentage =
    duration > 0
      ? Math.min(100, Math.max(0, (currentTime / duration) * 100))
      : 0;

  return (
    <footer
      aria-label="Reproductor actual"
      aria-hidden={!visible}
      // inert: evita que los controles ocultos reciban foco/teclado.
      inert={!visible}
      className={cn(
        "inset-x-0 border-t border-border bg-card duration-300 ease-out",
        placement === "above-navigation"
          ? cn(
            "absolute bottom-full transition-opacity",
            visible ? "lg:relative lg:bottom-auto" : "opacity-0 lg:bottom-0",
          )
          : cn("fixed bottom-0 z-40 transition-transform", visible
            ? "translate-y-0"
            : "translate-y-[calc(100%+3rem)] lg:translate-y-full"),
      )}
    >
      {/* Progreso como borde superior del componente. */}
      <div className="absolute inset-x-0 top-0 h-0.5 bg-muted">
        <div
          className="h-full bg-primary transition-[width] duration-300 ease-out"
          style={{ width: `${progressPercentage}%` }}
        />
      </div>

      <div className="flex items-center gap-3 px-3 py-2">
        <div className="flex shrink-0 max-lg:absolute max-lg:left-2 max-lg:bottom-15 max-lg:rounded-lg max-lg:border max-lg:border-b-0 max-lg:border-border max-lg:bg-card">
          <Button
            variant="ghost"
            size="icon"
            className="max-lg:size-11"
            aria-label="Detener reproducción"
            onClick={stopPlayback}
          >
            <X aria-hidden="true" data-icon="inline-start" />
          </Button>
        </div>

        {/* Zona clicable: abre la vista de reproducción fullscreen. */}
        <button
          type="button"
          onClick={openPlayerView}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
          aria-label={`Abrir reproductor de ${track.title}`}
        >
          {/* Miniatura de la pista actual (cacheada). */}
          <CachedImage
            src={isCurrentTrackLocal ? localArtwork ?? "/song_40x40.png" : track.thumbnail}
            alt={track.title}
            className="size-10 rounded-sm object-cover"
          />

          {/* Título y artistas (truncados si no caben). */}
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-medium">{track.title}</span>
            <span className="truncate text-xs text-muted-foreground">
              {formatArtistNames(track.artist)}
            </span>
          </div>

          {/* Duración y tiempo transcurrido. */}
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        </button>

        {/* Controles: anterior | play/pause | siguiente. */}
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Canción anterior"
            onClick={previousTrack}
          >
            <SkipBack />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={status.isPlaying ? "Pausar" : "Reproducir"}
            onClick={togglePlayPause}
          >
            {status.isPlaying ? <Pause /> : <Play />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Canción siguiente"
            onClick={nextTrack}
          >
            <SkipForward />
          </Button>
        </div>
      </div>
      <PlaybackNotice />
    </footer>
  );
}
