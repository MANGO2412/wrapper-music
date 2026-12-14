import { useRef, useState } from "react";
import { useNavigate } from "react-router";
import {
  CircleUserRound,
  EllipsisVertical,
  LayersPlus,
  ListPlus,
  Radio,
  type LucideIcon,
} from "lucide-react";

import { SongRow } from "@/components/catalog/song-row";
import { AddToPlaylistDialog } from "@/components/playlists/playlist-dialogs";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  Item,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { usePlayer } from "@/hooks/usePlayer";
import type { Song } from "@/interface/song";
import { formatArtistNames } from "@/lib/formatArtistNames";

// Props del sheet: la canción cuyas opciones se muestran.
interface SongOptionsSheetProps {
  /** Información de la canción (miniatura, título, artistas). */
  song: Song;
  onArtistNavigate?: () => void;
  onOptionsOpenChange?: (open: boolean) => void;
}

interface SongOption {
  icon: LucideIcon;
  label: string;
  onSelect: () => void;
}

export function SongOptionsSheet({ song, onArtistNavigate, onOptionsOpenChange }: SongOptionsSheetProps) {
  const navigate = useNavigate();
  const { addToQueue, startRadio } = usePlayer();
  const trigger = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<"options" | "closing-options" | "add" | null>(null);
  const artist = song.artist[0];
  const artistId = artist?.browseId?.trim();

  function handleStartRadio() {
    setPanel(null);
    startRadio(song);
  }

  function handleAddToQueue() {
    addToQueue(song);
    setPanel(null);
    toast.add({ title: "Canción añadida a la cola", type: "success" });
  }

  const options: SongOption[] = [
    { icon: Radio, label: "Iniciar radio", onSelect: handleStartRadio },
    { icon: ListPlus, label: "Añadir a una lista", onSelect: () => setPanel("closing-options") },
    { icon: LayersPlus, label: "Añadir a la cola", onSelect: handleAddToQueue },
  ];

  if (artistId) {
    const artistName = formatArtistNames([artist]);
    options.push({
      icon: CircleUserRound,
      label: artistName ? `Más de ${artistName}` : "Más del artista",
      onSelect: () => {
        setPanel(null);
        onArtistNavigate?.();
        void navigate(`/artist?id=${encodeURIComponent(artistId)}`);
      },
    });
  }

  return (
    <>
      <Drawer open={panel === "options"} showSwipeHandle
        onOpenChange={(open) => {
          if (open) onOptionsOpenChange?.(true);
          setPanel((current) => open ? "options" : current === "options" ? null : current);
        }}
        onOpenChangeComplete={(open) => {
          // Deja que el Drawer devuelva el foco antes de abrir el selector.
          if (!open) {
            onOptionsOpenChange?.(false);
            setPanel((current) => current === "closing-options" ? "add" : current);
          }
        }}>
        <DrawerTrigger render={<Button ref={trigger} variant="ghost" size="icon" aria-label={`Más opciones de ${song.title}`} />}>
          <EllipsisVertical className="size-6" />
        </DrawerTrigger>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle className="sr-only">Opciones de {song.title}</DrawerTitle>
          </DrawerHeader>
          <div className="min-h-0 overflow-y-auto px-4 pb-4">
            <SongRow song={song} className="w-full" wrapMetadata normalizeArtists />
            <ItemGroup className="pt-2">
              {options.map(({ icon: Icon, label, onSelect }) => (
                <Item key={label} render={<button type="button" />} onClick={onSelect}
                  className="w-full cursor-pointer flex-nowrap text-left hover:bg-muted">
                  <ItemMedia variant="icon"><Icon /></ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle className="line-clamp-none w-full wrap-anywhere">{label}</ItemTitle>
                  </ItemContent>
                </Item>
              ))}
            </ItemGroup>
          </div>
        </DrawerContent>
      </Drawer>
      {panel === "add" && <AddToPlaylistDialog song={song} returnFocus={trigger} onClose={() => setPanel(null)} />}
    </>
  );
}
