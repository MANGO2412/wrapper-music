import { useState } from "react";
import {
  closestCenter, DndContext, KeyboardSensor, MouseSensor, pointerWithin, TouchSensor, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type Modifier, type UniqueIdentifier,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowLeft, GripVertical, Pencil, Play, Trash } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";

import { SongRow } from "@/components/catalog/song-row";
import { DownloadProgress } from "@/components/playlists/download-progress";
import { PlaylistCover } from "@/components/playlists/playlist-cover";
import { PlaylistDeleteDialog, PlaylistNameDialog } from "@/components/playlists/playlist-dialogs";
import { Button } from "@/components/ui/button";
import { usePlaylistDownloads, usePlaylistQuery } from "@/hooks/useCustomPlaylists";
import { usePlayer } from "@/hooks/usePlayer";
import type { CustomPlaylist } from "@/interface/customPlaylist";
import { canRetryDownload } from "@/interface/playlistDownload";
import type { Song } from "@/interface/song";
import { customPlaylistService, FAVORITES_ID } from "@/service/customPlaylist";

const verticalMovement: Modifier = ({ transform }) => ({ ...transform, x: 0 });
const savedSongCollision: CollisionDetection = (args) => args.pointerCoordinates ? pointerWithin(args) : closestCenter(args);
const holdToDrag = { delay: 250, tolerance: 8 };

function SortableSong({ song, disabled, onSelect, onRemove }: {
  song: Song;
  disabled: boolean;
  onSelect: () => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: song.videoId,
    disabled,
  });

  return (
    <li ref={setNodeRef} className="relative flex items-center gap-2"
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 1 : undefined }}>
      <Button ref={setActivatorNodeRef} type="button" variant="ghost" size="icon"
        className="touch-none cursor-grab active:cursor-grabbing" disabled={disabled}
        {...attributes} {...listeners} aria-label={`Mover ${song.title}`}>
        <GripVertical aria-hidden="true" />
      </Button>
      <SongRow song={song} localArtwork className="w-auto min-w-0 flex-1" onSelect={onSelect} />
      <Button type="button" variant="ghost" size="icon" className="shrink-0"
        aria-label={`Quitar ${song.title} de la playlist`} onClick={onRemove}>
        <Trash aria-hidden="true" />
      </Button>
    </li>
  );
}

function PlaylistDetail({ playlist }: { playlist: CustomPlaylist }) {
  const [renameOpen, setRenameOpen] = useState(false);
  const [error, setError] = useState("");
  const { playCustomPlaylist, stopCustomPlaylist } = usePlayer();
  const navigate = useNavigate();
  const songIds = playlist.contentSong.map(({ song }) => song.videoId);
  const savedIds = new Set(songIds);
  const downloads = usePlaylistDownloads().filter((download) => download.playlistIds.includes(playlist.id)
    && !savedIds.has(download.videoId));
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: holdToDrag }),
    useSensor(TouchSensor, { activationConstraint: holdToDrag }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function songTitle(id: UniqueIdentifier) {
    return playlist.contentSong.find(({ song }) => song.videoId === id)?.song.title ?? "la canción";
  }

  async function saveSongPosition({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id || typeof active.id !== "string" || typeof over.id !== "string") return;
    const from = songIds.indexOf(active.id);
    const to = songIds.indexOf(over.id);
    if (from < 0 || to < 0) return;
    setError("");
    try {
      await customPlaylistService.moveSong(playlist.id, active.id, over.id, from < to ? "after" : "before");
    } catch {
      setError("No se pudo guardar el orden de las canciones.");
    }
  }

  async function removeSong(videoId: string) {
    setError("");
    try {
      await customPlaylistService.removeSong(playlist.id, videoId);
    } catch {
      setError("No se pudo quitar la canción.");
    }
  }

  async function removeFailedDownload(attemptId: string) {
    setError("");
    try {
      await customPlaylistService.removeFailedDownload(playlist.id, attemptId);
    } catch {
      setError("No se pudo eliminar la descarga fallida.");
    }
  }

  async function deletePlaylist() {
    await customPlaylistService.delete(playlist.id);
    stopCustomPlaylist(playlist.id);
    navigate("/library", { replace: true });
  }

  return (
    <>
      <header className="flex items-center gap-4">
        <div className="relative w-24 shrink-0 sm:w-36">
          <PlaylistCover playlist={playlist} />
          <Button size="icon-lg" className="absolute right-3 bottom-3 size-12 rounded-full"
            aria-label="Reproducir playlist" disabled={playlist.contentSong.length === 0}
            onClick={() => playCustomPlaylist(playlist.id, playlist.contentSong, 0)}>
            <Play aria-hidden="true" />
          </Button>
        </div>
        <div className="min-w-0">
          <h1 className="wrap-break-word text-2xl font-semibold sm:text-3xl">{playlist.name}</h1>
          <p className="text-sm text-muted-foreground">
            {playlist.contentSong.length === 1 ? "1 canción" : `${playlist.contentSong.length} canciones`}
          </p>
        </div>
        {playlist.id !== FAVORITES_ID && (
          <div className="ml-auto flex shrink-0 gap-2">
            <PlaylistNameDialog title="Renombrar playlist" initialName={playlist.name}
              open={renameOpen} onOpenChange={setRenameOpen}
              save={(name) => customPlaylistService.rename(playlist.id, name)}
              trigger={<Button variant="outline" size="icon" aria-label="Renombrar playlist"><Pencil /></Button>} />
            <PlaylistDeleteDialog name={playlist.name} onDelete={deletePlaylist} />
          </div>
        )}
      </header>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {playlist.contentSong.length === 0 && downloads.length === 0 && (
        <p className="text-muted-foreground">Esta playlist aún no tiene canciones.</p>
      )}
      <DndContext sensors={sensors} collisionDetection={savedSongCollision} modifiers={[verticalMovement]}
        onDragEnd={(event) => void saveSongPosition(event)}
        accessibility={{
          screenReaderInstructions: {
            draggable: "Pulsa Espacio o Enter para tomar la canción. Usa las flechas para moverla, Espacio o Enter para soltarla y Escape para cancelar.",
          },
          announcements: {
            onDragStart: ({ active }) => `Moviendo ${songTitle(active.id)}.`,
            onDragOver: ({ over }) => over
              ? `Posición ${songIds.indexOf(String(over.id)) + 1} de ${songIds.length}.`
              : "Fuera de la lista de canciones.",
            onDragEnd: ({ active, over }) => over && active.id !== over.id
              ? `Posición de destino: ${songIds.indexOf(String(over.id)) + 1} de ${songIds.length}.`
              : "La canción sigue en su posición.",
            onDragCancel: () => "Movimiento cancelado.",
          },
        }}>
        <ul className="flex flex-col gap-2">
          <SortableContext items={songIds} strategy={verticalListSortingStrategy}>
            {playlist.contentSong.map(({ song }, index) => (
              <SortableSong key={song.videoId} song={song} disabled={songIds.length < 2}
                onSelect={() => playCustomPlaylist(playlist.id, playlist.contentSong, index)}
                onRemove={() => void removeSong(song.videoId)} />
            ))}
          </SortableContext>
          {downloads.map((download) => {
            const { song, state, error } = download;
            return (
              <li key={song.videoId} className="flex flex-col gap-1">
                <SongRow song={song} className="relative w-full overflow-hidden" wrapMetadata>
                  {canRetryDownload(download) ? (
                    <div className="flex shrink-0 items-center gap-2">
                      {state === "cancelled" && <span className="text-xs text-muted-foreground">Cancelada</span>}
                      <Button variant="outline" size="sm"
                        onClick={() => void customPlaylistService.addSong(playlist.id, song).catch(() => undefined)}>
                        Reintentar
                      </Button>
                      {state === "failed" && (
                        <Button type="button" variant="ghost" size="icon"
                          aria-label={`Eliminar descarga fallida de ${song.title}`}
                          onClick={() => void removeFailedDownload(download.attemptId)}>
                          <Trash aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  ) : (
                    <DownloadProgress download={download} placement="row" />
                  )}
                </SongRow>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              </li>
            );
          })}
        </ul>
      </DndContext>
    </>
  );
}

export default function CustomPlaylistPage() {
  const { id } = useParams();
  const result = usePlaylistQuery(() => id ? customPlaylistService.get(id) : Promise.resolve(undefined), id);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 px-4 pt-5 pb-36 sm:px-6">
      <Link to="/library" className="flex w-fit items-center gap-2 rounded-md text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden="true" className="size-4" /> Volver a la biblioteca
      </Link>
      {!result && <p role="status">Cargando playlist…</p>}
      {result?.error && <p role="alert">{result.error}</p>}
      {result && !result.error && !result.data && <p>Esta playlist no existe.</p>}
      {result?.data && <PlaylistDetail key={result.data.id} playlist={result.data} />}
    </main>
  );
}
