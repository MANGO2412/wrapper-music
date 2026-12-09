import { useEffect, useMemo } from "react";
import { ArrowLeft } from "lucide-react";
import { useLocation, useNavigate, useSearchParams } from "react-router";

import { AlbumItem, AlbumItemSkeleton } from "@/components/catalog/album-item";
import { SongItem, SongItemSkeleton } from "@/components/catalog/song-item";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { useArtistMoreContent } from "@/hooks/useArtistMoreContent";
import type { ArtistMoreContentResult } from "@/interface/artistMoreContent";
import {
  ARTIST_MORE_CONTENT_SECTIONS,
  readArtistMoreContentRequest,
} from "@/lib/artistMoreContentNavigation";

const SONG_LIST = "flex flex-col gap-2";
const ALBUM_GRID = "grid grid-cols-[repeat(auto-fill,minmax(min(100%,8rem),1fr))] gap-4 sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]";

function MoreContentSkeleton({ isSongList }: { isSongList: boolean }) {
  return (
    <>
      <p role="status" className="sr-only">Cargando contenido…</p>
      <div aria-hidden="true" className={isSongList ? SONG_LIST : ALBUM_GRID}>
        {Array.from({ length: 6 }, (_, index) =>
          isSongList ? (
            <SongItemSkeleton key={index} className="w-full" />
          ) : (
            <AlbumItemSkeleton key={index} className="w-full" />
          ),
        )}
      </div>
    </>
  );
}

function MoreContentItems({ data }: { data: ArtistMoreContentResult }) {
  if (data.type === "song") {
    return (
      <ul role="list" className={SONG_LIST}>
        {data.items.map((song, index) => (
          <li key={`${song.videoId}-${index}`}>
            <SongItem song={song} useArtistPlaylist className="w-full" />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul role="list" className={ALBUM_GRID}>
      {data.items.map((album, index) => (
        <li key={`${album.browseId}-${index}`} className="min-w-0">
          <AlbumItem album={album} className="w-full" />
        </li>
      ))}
    </ul>
  );
}

export default function ArtistMoreContentPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const rawData = searchParams.get("data");
  const request = useMemo(() => readArtistMoreContentRequest(rawData), [rawData]);
  const { data, error, isLoading } = useArtistMoreContent(request);
  const title = request ? ARTIST_MORE_CONTENT_SECTIONS[request.type].title : "Más contenido";

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [rawData]);

  function goBack() {
    if (location.state?.fromArtist === true) navigate(-1);
    else navigate("/home", { replace: true });
  }

  let stateTitle = "No hay más contenido";
  let stateDescription = "Esta sección no tiene resultados disponibles.";
  if (!request) {
    stateTitle = "Enlace inválido";
    stateDescription = "Abre la sección desde la página del artista.";
  } else if (error) {
    stateTitle = "No se pudo cargar el contenido";
    stateDescription = "Revisa tu conexión y vuelve a abrir la sección.";
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-4 pb-24 sm:px-8">
      <header className="flex items-center gap-3">
        <Button variant="ghost" size="icon" aria-label="Volver" onClick={goBack}>
          <ArrowLeft aria-hidden="true" data-icon="inline-start" />
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      </header>

      {isLoading ? (
        <MoreContentSkeleton isSongList={request?.type === "song"} />
      ) : data?.items.length ? (
        <MoreContentItems data={data} />
      ) : (
        <Empty role={error ? "alert" : "status"}>
          <EmptyHeader>
            <EmptyTitle>{stateTitle}</EmptyTitle>
            <EmptyDescription>{stateDescription}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </main>
  );
}
