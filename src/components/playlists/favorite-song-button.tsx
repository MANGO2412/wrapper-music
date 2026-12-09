import { useState } from "react";
import { Star } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { usePlaylistDownloads, usePlaylistQuery } from "@/hooks/useCustomPlaylists";
import type { Song } from "@/interface/song";
import { cn } from "@/lib/utils";
import { customPlaylistService, FAVORITES_ID } from "@/service/customPlaylist";

export function FavoriteSongButton({ song }: { song: Song }) {
  const favorites = usePlaylistQuery(() => customPlaylistService.get(FAVORITES_ID), FAVORITES_ID);
  const downloads = usePlaylistDownloads();
  const [addition, setAddition] = useState<"saving" | "committed" | null>(null);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const saved = favorites?.data?.contentSong.some((item) => item.song.videoId === song.videoId) ?? false;
  const downloading = downloads.some((item) => item.playlistId === FAVORITES_ID &&
    item.song.videoId === song.videoId && item.state === "downloading");
  const adding = addition !== null || downloading;
  const marked = saved || adding;
  const disabled = !favorites || !!favorites.error || adding || removing;
  const message = error || favorites?.error;

  // Evita que la estrella se desmarque entre el guardado y la actualización de la consulta.
  if (saved && addition === "committed") setAddition(null);

  async function toggleFavorite() {
    if (disabled) return;
    setError("");

    if (!saved) {
      setAddition("saving");
      try {
        await toast.promise(customPlaylistService.addSong(FAVORITES_ID, song), {
          loading: { title: "Añadiendo a Favoritas…", description: song.title },
          success: { title: "Canción añadida a Favoritas", description: song.title },
          error: (error: unknown) => ({
            title: "No se pudo añadir a Favoritas",
            description: error instanceof Error ? error.message : "Puedes reintentar desde el reproductor.",
          }),
        });
        setAddition("committed");
      } catch {
        setAddition(null);
      }
      return;
    }

    setRemoving(true);
    try {
      await customPlaylistService.removeSong(FAVORITES_ID, song.videoId);
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo actualizar Favoritas.");
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="relative flex shrink-0 items-center">
      <Button variant="ghost" size="icon-lg"
        aria-label={marked ? "Quitar de Favoritas" : "Añadir a Favoritas"}
        aria-pressed={marked}
        className={cn(adding && "disabled:opacity-100")}
        disabled={disabled}
        onClick={() => void toggleFavorite()}>
        <Star className={cn("size-8", marked && "fill-current text-primary")} />
      </Button>
      {message && (
        <p role="alert" className="absolute top-full left-0 z-10 w-60 rounded-md bg-popover p-2 text-xs text-destructive">
          {message}
        </p>
      )}
    </div>
  );
}
