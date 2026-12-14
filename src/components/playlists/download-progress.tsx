import { Progress } from "@base-ui/react/progress";
import { useEffect, useState } from "react";

import type { PlaylistDownload } from "@/interface/playlistDownload";
import { cn } from "@/lib/utils";

const PREPARATION_DELAY_MS = 3_000;

export function DownloadProgress({ download, placement }: {
  download: PlaylistDownload;
  placement: "toast" | "row";
}) {
  const { state, percent, song, audioRequestedAt } = download;
  const waitingSince = placement === "toast" && state === "preparing" ? audioRequestedAt : undefined;
  const [delayedSince, setDelayedSince] = useState<number>();

  useEffect(() => {
    if (waitingSince === undefined) return;
    const remaining = Math.max(0, waitingSince + PREPARATION_DELAY_MS - Date.now());
    const timer = window.setTimeout(() => setDelayedSince(waitingSince), remaining);
    return () => window.clearTimeout(timer);
  }, [waitingSince]);

  const delayed = waitingSince !== undefined && delayedSince === waitingSince;
  const status = state === "saving" ? "Guardando…"
    : state === "pending" || state === "preparing" ? "Preparando descarga…"
      : state === "completed" ? "Guardada" : "Descargando…";
  const atBottom = placement === "row";

  return (
    <Progress.Root value={percent} aria-label={`Descarga de ${song.title}`} aria-valuetext={percent === null ? status : `${status} ${percent} %`}
      className={cn("flex min-w-0 flex-col gap-1", atBottom && "shrink-0")}
    >
      <div className="flex justify-between gap-2 text-xs text-muted-foreground">
        <span>{status}</span>
        {percent !== null && <span className="tabular-nums">{percent} %</span>}
      </div>
      <Progress.Track className={cn("h-1 overflow-hidden bg-primary/15", atBottom ? "absolute inset-x-0 bottom-0" : "rounded-full")}>
        {percent === null ? (
          <span data-delayed={delayed || undefined}
            className={cn("block h-full w-1/3 rounded-full bg-primary", delayed && "motion-safe:animate-pulse")} />
        ) : (
          <Progress.Indicator className="h-full bg-primary motion-safe:transition-[width]" />
        )}
      </Progress.Track>
    </Progress.Root>
  );
}
