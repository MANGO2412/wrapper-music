import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";

import { CachedImage } from "@/components/cached-image";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/context/auth-context";
import { canCancelDownload, canRetryDownload, isDownloadActive, type PlaylistDownload } from "@/interface/playlistDownload";
import { playlistDownloadRepository } from "@/lib/customPlaylistRepository";
import { formatArtistNames } from "@/lib/formatArtistNames";
import { cancelPlaylistDownload, retryPlaylistDownload } from "@/service/playlistDownloads";
import { DownloadProgress } from "./download-progress";

const DOWNLOAD_TOAST_ID = "playlist-downloads";
const DownloadGroupContext = createContext<PlaylistDownload[]>([]);

function DownloadToastItem({ download }: { download: PlaylistDownload }) {
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const { song } = download;
  const cancelled = download.state === "cancelled";

  async function runAction(action: (attemptId: string) => Promise<void>, errorMessage: string) {
    setBusy(true);
    setActionError("");
    try {
      await action(download.attemptId);
    } catch {
      setActionError(errorMessage);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <CachedImage src={song.thumbnail || "/song_40x40.png"} alt=""
          errorImageUrl="/song_40x40.png" className="size-10 shrink-0 rounded-md object-cover" />
        <div className="min-w-0">
          <p className="wrap-break-word text-sm font-medium">{song.title}</p>
          <p className="wrap-break-word text-xs text-muted-foreground">{formatArtistNames(song.artist)}</p>
        </div>
      </div>
      {canRetryDownload(download) ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {cancelled ? <p role="status" className="text-xs text-muted-foreground">Cancelada</p>
            : <p role="alert" className="text-xs text-destructive">{download.error || "No se pudo guardar la canción."}</p>}
          <Button variant="outline" size="sm" type="button" disabled={busy}
            onClick={() => void runAction(retryPlaylistDownload, "No se pudo iniciar el reintento.")}>
            Reintentar
          </Button>
        </div>
      ) : (
        <>
          <DownloadProgress download={download} placement="toast" />
          {canCancelDownload(download) && (
            <Button variant="ghost" size="sm" type="button" className="self-end" disabled={busy}
              onClick={() => void runAction(cancelPlaylistDownload, "No se pudo cancelar la descarga.")}>
              Cancelar
            </Button>
          )}
        </>
      )}
      {actionError && <p role="alert" className="text-xs text-destructive">{actionError}</p>}
    </div>
  );
}

function DownloadToastBody() {
  const downloads = useContext(DownloadGroupContext);
  const [selectedId, setSelectedId] = useState<string>();
  const index = Math.max(0, downloads.findIndex(({ videoId }) => videoId === selectedId));
  const selected = downloads[index];
  if (!selected) return null;

  const total = downloads.length;
  const saved = downloads.filter(({ state }) => state === "completed").length;
  return (
    <div className="mt-2 flex flex-col gap-2">
      {total > 1 && <p role="status" className="text-xs text-muted-foreground">{saved} de {total} guardadas</p>}
      <DownloadToastItem key={selected.attemptId} download={selected} />
      {total > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" size="sm" type="button" disabled={index === 0}
            onClick={() => setSelectedId(downloads[index - 1].videoId)}>Anterior</Button>
          <span role="status" className="text-xs text-muted-foreground">Canción {index + 1} de {total}</span>
          <Button variant="ghost" size="sm" type="button" disabled={index === total - 1}
            onClick={() => setSelectedId(downloads[index + 1].videoId)}>Siguiente</Button>
        </div>
      )}
    </div>
  );
}

type ToastType = "loading" | "error" | "cancelled" | "success";

export function DownloadToasts({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  return session ? <DownloadToastProvider>{children}</DownloadToastProvider> : children;
}

function DownloadToastProvider({ children }: { children: ReactNode }) {
  const downloads = useLiveQuery(() => playlistDownloadRepository.list().catch(() => undefined));
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const previousAttempts = useRef<Map<string, string> | null>(null);
  const currentType = useRef<ToastType | undefined>(undefined);

  useEffect(() => () => {
    if (currentType.current) toast.close(DOWNLOAD_TOAST_ID);
  }, []);

  useEffect(() => {
    if (!downloads) return;
    const previous = previousAttempts.current;
    previousAttempts.current = new Map(downloads.map(({ videoId, attemptId }) => [videoId, attemptId]));

    const incoming = downloads.filter(({ videoId, state, attemptId }) => (
      previous ? previous.get(videoId) !== attemptId : state !== "completed"
    ));
    const byId = new Map(downloads.map((download) => [download.videoId, download]));
    const retained = groupIds.filter((videoId) => byId.has(videoId));
    const additions = incoming.length && !retained.length
      ? downloads.filter((download) => isDownloadActive(download) || incoming.includes(download))
      : incoming;
    additions.sort((a, b) => (a.requestedAt ?? 0) - (b.requestedAt ?? 0));
    const ids = [...new Set([...retained, ...additions.map(({ videoId }) => videoId)])];
    if (ids.length !== groupIds.length || ids.some((id, index) => id !== groupIds[index])) setGroupIds(ids);

    const group = ids.flatMap((id) => byId.get(id) ?? []);
    if (!group.length) {
      if (currentType.current) toast.close(DOWNLOAD_TOAST_ID);
      return;
    }

    const type = group.some(isDownloadActive) ? "loading" : group.some(({ state }) => state === "failed") ? "error"
      : group.some(({ state }) => state === "cancelled") ? "cancelled" : "success";
    const timeout = type === "success" ? 5_000 : 0;
    if (!currentType.current) {
      toast.add({
        id: DOWNLOAD_TOAST_ID,
        title: "Descargas",
        type,
        timeout,
        data: { body: <DownloadToastBody /> },
        onClose() {
          currentType.current = undefined;
          setGroupIds([]);
        },
      });
    } else if (currentType.current !== type || (type === "success" && incoming.length > 0)) {
      toast.update(DOWNLOAD_TOAST_ID, { type, timeout });
    }
    currentType.current = type;
  }, [downloads, groupIds]);

  const byId = new Map(downloads?.map((download) => [download.videoId, download]));
  const group = groupIds.flatMap((id) => byId.get(id) ?? []);
  return <DownloadGroupContext.Provider value={group}>{children}</DownloadGroupContext.Provider>;
}
