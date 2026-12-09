/**
 * src/components/catalog/song-options-sheet.tsx
 * ===========================================================================
 * Bottom sheet (Drawer) con las opciones de una canción.
 *
 * Responsabilidad (SRP): componer el modal de opciones que se abre desde el
 * botón ⋮ de una canción: re-renderiza la información de la canción (sin el
 * botón de opciones) y muestra la lista de acciones disponibles.
 *
 * DIP: recibe la canción por props (no la obtiene de ningún store global).
 * OCP: las opciones son DATOS; añadir una acción = añadir una entrada al
 * array devuelto por getSongOptions, sin tocar el render.
 * ===========================================================================
 */

// Iconos de cada opción (objetos de lucide-react, no strings).
import {
  CircleUserRound,
  EllipsisVertical,
  LayersPlus,
  ListPlus,
  Play,
  Radio,
  type LucideIcon,
} from "lucide-react";

// Button de shadcn: se reutiliza el mismo botón ⋮ como trigger del drawer.
import { Button } from "@/components/ui/button";
// Drawer de shadcn (Base UI): bottom sheet con asa de arrastre.
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
// Item de shadcn: fila de cada opción.
import {
  Item,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
// Fila visual reutilizable de la canción (sin botón de opciones).
import { SongRow } from "@/components/catalog/song-row";
// Interfaz Song: contrato de datos de la canción.
import type { Song } from "@/interface/song";
import { useRef, useState } from "react";
import { AddToPlaylistDialog } from "@/components/playlists/playlist-dialogs";

// Props del sheet: la canción cuyas opciones se muestran.
interface SongOptionsSheetProps {
  /** Información de la canción (miniatura, título, artistas). */
  song: Song;
}

// Contrato de una opción: icono + texto visible.
interface SongOption {
  icon: LucideIcon;
  label: string;
  onSelect?: () => void;
}

/**
 * Construye la lista de opciones para una canción.
 * El nombre del artista se toma del primer artista de la canción.
 */
function getSongOptions(song: Song, addToPlaylist: () => void): SongOption[] {
  const artistName = song.artist[0]?.name ?? "este artista";

  return [
    { icon: Radio, label: "Iniciar radio" },
    { icon: Play, label: "Reproducir a continuación" },
    { icon: ListPlus, label: "Añadir a una lista", onSelect: addToPlaylist },
    { icon: LayersPlus, label: "Añadir a la cola" },
    { icon: CircleUserRound, label: `Más de ${artistName}` },
  ];
}

/**
 * Bottom sheet de opciones de una canción.
 */
export function SongOptionsSheet({ song }: SongOptionsSheetProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<"options" | "closing-options" | "add" | null>(null);
  const options = getSongOptions(song, () => setPanel("closing-options"));

  return (
    <>
      <Drawer open={panel === "options"} showSwipeHandle
        onOpenChange={(open) => setPanel((current) => open ? "options" : current === "options" ? null : current)}
        onOpenChangeComplete={(open) => {
          // Deja que el Drawer devuelva el foco antes de abrir el selector.
          if (!open) setPanel((current) => current === "closing-options" ? "add" : current);
        }}>
        <DrawerTrigger render={<Button ref={trigger} variant="ghost" size="icon" aria-label={`Más opciones de ${song.title}`} />}>
          <EllipsisVertical />
        </DrawerTrigger>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle className="sr-only">Opciones de {song.title}</DrawerTitle>
          </DrawerHeader>
          <div className="flex justify-center px-4 pb-2">
            <SongRow song={song} />
          </div>
          <ItemGroup className="overflow-y-auto px-2 pb-4">
            {options.map(({ icon: Icon, label, onSelect }) => (
              <Item key={label} render={<button type="button" />} onClick={onSelect}
                className="w-full cursor-pointer text-left hover:bg-muted">
                <ItemMedia variant="icon"><Icon /></ItemMedia>
                <ItemContent><ItemTitle>{label}</ItemTitle></ItemContent>
              </Item>
            ))}
          </ItemGroup>
        </DrawerContent>
      </Drawer>
      {panel === "add" && <AddToPlaylistDialog song={song} returnFocus={trigger} onClose={() => setPanel(null)} />}
    </>
  );
}
