/**
 * src/lib/formatTime.ts
 * ===========================================================================
 * Utilidad de formato de tiempo compartida por los componentes del reproductor
 * (vista fullscreen y FooterPlayer).
 * ===========================================================================
 */

/** Formatea segundos como "m:ss". */
export function formatTime(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
