import { Music, Star } from "lucide-react";

import { usePlaylistThumbnail } from "@/hooks/useCustomPlaylists";
import type { CustomPlaylist } from "@/interface/customPlaylist";
import { cn } from "@/lib/utils";
import { FAVORITES_ID } from "@/service/customPlaylist";

function CoverTile({ videoId, className }: { videoId: string; className?: string }) {
  const thumbnail = usePlaylistThumbnail(videoId);
  return (
    <img src={thumbnail ?? "/song_300x300.png"} alt="" loading="lazy"
      className={cn("size-full min-h-0 object-cover", className)} />
  );
}

export function PlaylistCover({ playlist }: { playlist: CustomPlaylist }) {
  const tracks = playlist.contentSong.slice(0, 4);
  const favorites = playlist.id === FAVORITES_ID;

  return (
    <span aria-hidden="true" className={cn(
      "block aspect-square overflow-hidden rounded-xl",
      favorites ? "grid place-items-center bg-primary text-primary-foreground"
        : "bg-muted text-muted-foreground",
      !favorites && tracks.length === 0 && "grid place-items-center",
      !favorites && tracks.length > 1 && "grid grid-cols-2",
      !favorites && tracks.length > 2 && "grid-rows-2",
    )}>
      {favorites ? <Star className="size-1/3 fill-current" /> : tracks.length === 0
        ? <Music className="size-1/3" />
        : tracks.map(({ song }, index) => (
          <CoverTile key={song.videoId} videoId={song.videoId}
            className={cn(tracks.length === 3 && index === 0 && "row-span-2")} />
        ))}
    </span>
  );
}
