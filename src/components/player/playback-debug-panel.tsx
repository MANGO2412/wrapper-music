import { useContext } from "react";

import { PlaybackDebugContext } from "@/context/player-context";

export function PlaybackDebugPanel() {
  const events = useContext(PlaybackDebugContext);
  if (events === null) return null;

  return (
    <details open className="w-full min-w-0 rounded-lg border border-border bg-card p-3 text-card-foreground">
      <summary className="cursor-pointer text-sm font-medium">Diagnóstico de reproducción ({events.length})</summary>
      {events.length > 0 ? (
        <pre
          aria-label="Eventos de reproducción, más recientes primero"
          tabIndex={0}
          className="mt-2 max-h-64 overflow-auto wrap-break-word whitespace-pre-wrap text-xs text-muted-foreground"
        >
          {[...events].reverse().join("\n")}
        </pre>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Todavía no hay eventos registrados.</p>
      )}
    </details>
  );
}
