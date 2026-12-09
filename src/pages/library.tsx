import { useState } from "react";
import { Plus } from "lucide-react";
import { Link } from "react-router";

import { PlaylistCover } from "@/components/playlists/playlist-cover";
import { PlaylistNameDialog } from "@/components/playlists/playlist-dialogs";
import { Button } from "@/components/ui/button";
import { usePlaylistCatalog } from "@/hooks/useCustomPlaylists";
import { usePlayer } from "@/hooks/usePlayer";
import { cn } from "@/lib/utils";
import { customPlaylistService } from "@/service/customPlaylist";

export default function Library() {
  const catalog = usePlaylistCatalog();
  const [createOpen, setCreateOpen] = useState(false);
  const { currentTrack } = usePlayer();

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 pt-6 pb-36 sm:px-6">
      <h2 className="text-lg font-semibold tracking-tight">Tus playlists</h2>
      {!catalog && <p role="status">Cargando playlists…</p>}
      {catalog?.error && <p role="alert">{catalog.error}</p>}
      <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {catalog?.data?.map((playlist) => (
          <li key={playlist.id} className="min-w-0">
            <Link to={`/library/playlist/${playlist.id}`} className="flex flex-col gap-2 rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
              <PlaylistCover playlist={playlist} />
              <span className="truncate text-sm font-medium" title={playlist.name}>{playlist.name}</span>
            </Link>
          </li>
        ))}
      </ul>
      <PlaylistNameDialog title="Crear playlist" open={createOpen} onOpenChange={setCreateOpen}
        save={customPlaylistService.create}
        trigger={<Button size="icon-lg" aria-label="Crear playlist" className={cn(
          "fixed right-4 z-30 size-14 rounded-full shadow-lg sm:right-6",
          currentTrack ? "bottom-[calc(9.5rem+env(safe-area-inset-bottom))]" : "bottom-[calc(4.75rem+env(safe-area-inset-bottom))]",
        )}><Plus className="font-extrabold size-6 " /></Button>} />
    </main>
  );
}
