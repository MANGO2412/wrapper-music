import { useRef, useState, type FormEvent, type RefObject } from "react";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Dialog } from "@base-ui/react/dialog";
import { Trash } from "lucide-react";

import { PlaylistCover } from "@/components/playlists/playlist-cover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { usePlaylistCatalog, usePlaylistDownloads } from "@/hooks/useCustomPlaylists";
import type { Song } from "@/interface/song";
import { customPlaylistService } from "@/service/customPlaylist";

interface NameDialogProps {
  title: string;
  initialName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  save: (name: string) => Promise<unknown>;
  trigger: React.ReactElement;
}

function DialogContent({ children, initialFocus, returnFocus }: {
  children: React.ReactNode;
  initialFocus?: RefObject<HTMLElement | null>;
  returnFocus?: RefObject<HTMLElement | null>;
}) {
  return (
    <Dialog.Portal>
      <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/60" />
      <Dialog.Popup initialFocus={initialFocus} finalFocus={returnFocus} className="fixed top-1/2 left-1/2 z-50 flex max-h-[85dvh] w-[calc(100%-2rem)] max-w-sm -translate-1/2 flex-col gap-4 overflow-y-auto rounded-xl border border-border bg-popover p-5 text-popover-foreground shadow-lg">
        {children}
      </Dialog.Popup>
    </Dialog.Portal>
  );
}

export function PlaylistNameDialog({ title, initialName = "", open, onOpenChange, save, trigger }: NameDialogProps) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");
    setSaving(true);
    try {
      const name = new FormData(event.currentTarget).get("name");
      await save(typeof name === "string" ? name : "");
      onOpenChange(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo guardar la playlist.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => {
      if (saving) return;
      setError("");
      onOpenChange(nextOpen);
    }}>
      <Dialog.Trigger render={trigger} />
      <DialogContent>
        <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <div className="flex flex-col gap-2" data-invalid={error ? "" : undefined}>
            <label htmlFor="custom-playlist-name" className="text-sm font-medium">Nombre</label>
            <Input id="custom-playlist-name" name="name" defaultValue={initialName}
              aria-invalid={!!error} aria-describedby={error ? "custom-playlist-name-error" : undefined} />
            {error && <p id="custom-playlist-name-error" role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <div className="flex justify-end gap-2">
            <Dialog.Close render={<Button variant="outline" disabled={saving} />}>Cancelar</Dialog.Close>
            <Button type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog.Root>
  );
}

export function PlaylistDeleteDialog({ name, onDelete }: {
  name: string;
  onDelete: () => Promise<void>;
}) {
  const cancelButton = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  async function confirmDelete() {
    if (deleting) return;
    setError("");
    setDeleting(true);
    try {
      await onDelete();
      setOpen(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo eliminar la playlist.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AlertDialog.Root open={open} onOpenChange={(nextOpen, details) => {
      if (deleting) {
        details.cancel();
        return;
      }
      setError("");
      setOpen(nextOpen);
    }}>
      <AlertDialog.Trigger render={<Button variant="outline" size="icon" aria-label="Eliminar playlist" />}>
        <Trash aria-hidden="true" />
      </AlertDialog.Trigger>
      <DialogContent initialFocus={cancelButton}>
        <AlertDialog.Title className="text-lg font-semibold">Eliminar playlist</AlertDialog.Title>
        <AlertDialog.Description className="wrap-break-word text-sm text-muted-foreground">
          Se eliminará «{name}» y los archivos guardados en este dispositivo que solo usa esta playlist.
        </AlertDialog.Description>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <AlertDialog.Close render={<Button ref={cancelButton} variant="outline" disabled={deleting} />}>
            Cancelar
          </AlertDialog.Close>
          <Button variant="destructive" disabled={deleting} onClick={() => void confirmDelete()}>
            {deleting ? "Eliminando…" : "Eliminar"}
          </Button>
        </div>
      </DialogContent>
    </AlertDialog.Root>
  );
}

export function AddToPlaylistDialog({ song, returnFocus, onClose }: {
  song: Song;
  returnFocus: RefObject<HTMLElement | null>;
  onClose: () => void;
}) {
  const result = usePlaylistCatalog();
  const downloads = usePlaylistDownloads();
  const [open, setOpen] = useState(true);

  function addToPlaylist(playlistId: string, playlistName: string) {
    const request = customPlaylistService.addSong(playlistId, song);
    const description = `${song.title} · ${playlistName}`;
    setOpen(false);
    void toast.promise(request, {
      loading: { title: "Descargando canción…", description },
      success: { title: "Canción añadida", description },
      error: (error: unknown) => ({
        title: "No se pudo añadir la canción",
        description: `${description}. ${error instanceof Error ? error.message : "Puedes reintentar desde la playlist."}`,
      }),
    }).catch(() => {
      // El toast ya muestra el error de la operación.
    });
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}
      onOpenChangeComplete={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <DialogContent returnFocus={returnFocus}>
        <Dialog.Title className="text-lg font-semibold">Añadir a una lista</Dialog.Title>
        <Dialog.Description className="text-sm text-muted-foreground">{song.title}</Dialog.Description>
        {!result && <p role="status">Cargando playlists…</p>}
        {result?.error && <p role="alert">{result.error}</p>}
        <ul className="flex flex-col gap-2">
          {result?.data?.map((playlist) => {
            const songCount = playlist.contentSong.length;
            const saved = playlist.contentSong.some((item) => item.song.videoId === song.videoId);
            const download = downloads.find((item) => item.playlistId === playlist.id && item.song.videoId === song.videoId);
            const downloading = download?.state === "downloading";
            return (
              <li key={playlist.id}>
                <Button variant="ghost" type="button"
                  className="h-auto w-full justify-start gap-3 rounded-none border-0 py-2 text-left active:bg-muted"
                  disabled={saved || downloading}
                  onClick={() => addToPlaylist(playlist.id, playlist.name)}>
                  <span className="block size-10 shrink-0"><PlaylistCover playlist={playlist} /></span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{playlist.name}</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      {songCount === 1 ? "1 canción" : `${songCount} canciones`}
                    </span>
                  </span>
                  {saved ? "Guardada" : download?.state === "failed" ? "Reintentar" : null}
                </Button>
              </li>
            );
          })}
        </ul>
        <Dialog.Close render={<Button variant="ghost" className="self-end" />}>Cerrar</Dialog.Close>
      </DialogContent>
    </Dialog.Root>
  );
}
