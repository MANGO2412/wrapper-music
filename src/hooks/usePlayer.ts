import { useContext } from "react";

import {
  PlayerContext,
  type PlayerContextValue,
} from "@/context/player-context";

/**
 * Hook de acceso al contexto del reproductor de audio.
 * Debe usarse dentro de <PlayerProvider>.
 *
 * playSong acepta un segundo argumento para usar la playlist de la canción.
 */
export function usePlayer(): PlayerContextValue {
  const context = useContext(PlayerContext);

  if (!context) {
    throw new Error("usePlayer must be used within a PlayerProvider.");
  }

  return context;
}
