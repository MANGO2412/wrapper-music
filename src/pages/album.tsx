import { useEffect, useState } from "react";
import { ArrowLeft, AudioLines, Play } from "lucide-react";
import { useLocation, useNavigate, useSearchParams } from "react-router";

import { CachedImage } from "@/components/cached-image";
import { AlbumItem, AlbumItemSkeleton } from "@/components/catalog/album-item";
import { CatalogSection } from "@/components/catalog/catalog-section";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Item } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { useAlbumPage } from "@/hooks/useAlbumPage";
import { usePlayer } from "@/hooks/usePlayer";
import { cn } from "@/lib/utils";

const DESCRIPTION_LIMIT = 240;
const ALBUM_COVER_FALLBACK = "/album_160x160.png";
const ALBUM_HEADER_LAYOUT =
  "relative isolate flex flex-col items-center gap-5 overflow-hidden rounded-card p-4 sm:flex-row sm:gap-6 sm:p-6";
const ALBUM_COVER_LAYOUT = "relative w-full max-w-64 shrink-0 sm:w-56";
const ALBUM_PLAY_POSITION = "absolute right-3 bottom-3 size-12 rounded-full";
const ALBUM_DETAILS_LAYOUT = "flex w-full min-w-0 flex-1 flex-col items-center gap-3 text-center";

function AlbumPageSkeleton() {
  return (
    <>
      <p role="status" className="sr-only">Cargando álbum</p>
      <div aria-hidden="true" inert className="flex w-full flex-col gap-8">
        <div className={cn(ALBUM_HEADER_LAYOUT, "bg-muted/30")}>
          <div className={ALBUM_COVER_LAYOUT}>
            <Skeleton className="aspect-square w-full rounded-card" />
            <Skeleton className={cn(ALBUM_PLAY_POSITION, "bg-primary/30")} />
          </div>
          <div className={ALBUM_DETAILS_LAYOUT}>
            <Skeleton className="h-9 w-2/3 sm:h-10" />
            <Skeleton className="h-5 w-1/2" />
            <div className="flex w-full flex-col items-center gap-2">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-5/6" />
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="mt-1 h-5 w-16" />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">Canciones</h2>
          <div className="flex flex-col gap-1">
            {Array.from({ length: 4 }, (_, index) => (
              <Item key={index} className="flex-nowrap">
                <div className="flex w-8 shrink-0 justify-center">
                  <Skeleton className="h-4 w-3" />
                </div>
                <div className="flex h-9 min-w-0 flex-1 flex-col justify-center gap-1">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
                <Skeleton className="h-3 w-8 shrink-0" />
              </Item>
            ))}
          </div>
        </div>

        <CatalogSection title="Álbumes relacionados">
          {Array.from({ length: 5 }, (_, index) => (
            <AlbumItemSkeleton key={index} />
          ))}
        </CatalogSection>
      </div>
    </>
  );
}

function AlbumDescription({ text }: { text: string }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const canExpand = text.length > DESCRIPTION_LIMIT;
  const visibleText = canExpand && !isExpanded
    ? `${text.slice(0, DESCRIPTION_LIMIT).trimEnd()}…`
    : text;

  return (
    <div className="flex min-w-0 flex-col items-center gap-1">
      <p id="album-description" className="whitespace-pre-line wrap-anywhere text-sm text-muted-foreground">
        {visibleText}
      </p>
      {canExpand && (
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={isExpanded}
          aria-controls="album-description"
          onClick={() => setIsExpanded((expanded) => !expanded)}
        >
          {isExpanded ? "Ver menos" : "Ver más"}
        </Button>
      )}
    </div>
  );
}

export default function AlbumPage() {
  const [params] = useSearchParams();
  const browseId = params.get("id")?.trim() ?? "";
  const navigate = useNavigate();
  const location = useLocation();
  const { data, isLoading, error } = useAlbumPage({ browseId });
  const { albumBrowseId, currentPlaylistIndex, currentTrack, playAlbum, status } = usePlayer();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [browseId]);

  const album = data?.albumContent;
  const songs = album?.songs ?? [];
  const related = data?.releaseAlbum ?? [];
  const cover = album?.thumbnail?.replace("w60-h60", "w300-h300") || ALBUM_COVER_FALLBACK;
  const year = album?.year && /^\d{4}$/.test(album.year) ? album.year : null;
  const metadata = [album?.artist?.name, year, album?.duration].filter(Boolean).join(" · ");

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 pt-4 pb-24 sm:px-8">
      <Button
        variant="ghost"
        size="icon"
        className="self-start"
        aria-label="Volver"
        onClick={() => {
          if (location.state?.fromAlbumCard) navigate(-1);
          else navigate("/home", { replace: true });
        }}
      >
        <ArrowLeft aria-hidden="true"  className="size-6"/>
      </Button>

      {isLoading ? (
        <AlbumPageSkeleton />
      ) : error || !album ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{error ? "No se pudo cargar el álbum" : "Álbum no encontrado"}</EmptyTitle>
            <EmptyDescription>
              {error ? "Revisa tu conexión e intenta de nuevo." : "Esta página de álbum no está disponible."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <section
            aria-labelledby="album-title"
            className={ALBUM_HEADER_LAYOUT}
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
              <CachedImage
                src={cover}
                alt=""
                errorImageUrl={ALBUM_COVER_FALLBACK}
                loading="eager"
                className="size-full scale-125 object-cover blur-3xl"
              />
              <div className="absolute inset-0 bg-background/90" />
            </div>
            <div className={ALBUM_COVER_LAYOUT}>
              <CachedImage
                src={cover}
                alt=""
                errorImageUrl={ALBUM_COVER_FALLBACK}
                loading="eager"
                className="aspect-square w-full rounded-card object-cover"
              />
              <Button
                size="icon-lg"
                className={ALBUM_PLAY_POSITION}
                aria-label="Reproducir álbum"
                disabled={!songs.length}
                onClick={() => playAlbum(browseId, songs, 0)}
              >
                <Play aria-hidden="true" />
              </Button>
            </div>
            <div className={ALBUM_DETAILS_LAYOUT}>
              <h1 id="album-title" className="wrap-anywhere text-3xl font-bold tracking-tight sm:text-4xl">
                {album.title}
              </h1>
              {metadata && <p className="text-sm text-muted-foreground">{metadata}</p>}
              {album.description?.trim() && (
                <AlbumDescription key={browseId} text={album.description.trim()} />
              )}
            </div>
          </section>

          <section aria-labelledby="album-tracks" className="flex flex-col gap-3">
            <h2 id="album-tracks" className="text-xl font-semibold">Canciones</h2>
            {songs.length ? (
              <ol role="list" className="flex flex-col gap-1">
                {songs.map((song, index) => {
                  const isPlaying = status.isPlaying && albumBrowseId === browseId &&
                    currentPlaylistIndex === index && currentTrack?.videoId === song.videoId;
                  const artists = song.artist.map((artist) => artist.name).join(", ");
                  return (
                    <li key={`${song.videoId}-${index}`}>
                      <Item
                        render={<button type="button" />}
                        variant={isPlaying ? "muted" : "default"}
                        className="min-w-0 flex-nowrap text-left hover:bg-muted"
                        aria-current={isPlaying || undefined}
                        onClick={() => playAlbum(browseId, songs, index)}
                      >
                        <span className="flex w-8 shrink-0 items-center justify-center gap-1 tabular-nums text-muted-foreground">
                          {index + 1}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate font-medium">{song.title}</span>
                          {artists && <span className="truncate text-xs text-muted-foreground">{artists}</span>}
                        </span>
                        {isPlaying && (
                          <span className="shrink-0 text-primary">
                            <AudioLines className="size-4" aria-hidden="true" />
                            <span className="sr-only">En reproducción</span>
                          </span>
                        )}
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                          {song.duration ?? "—"}
                        </span>
                      </Item>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <Empty><EmptyHeader><EmptyTitle>No hay canciones disponibles</EmptyTitle></EmptyHeader></Empty>
            )}
          </section>

          {related.length > 0 ? (
            <CatalogSection key={browseId} title="Álbumes relacionados">
              {related.map((item, index) => (
                <AlbumItem key={`${item.browseId}-${index}`} album={item} />
              ))}
            </CatalogSection>
          ) : (
            <section aria-labelledby="album-related" className="flex flex-col gap-3">
              <h2 id="album-related" className="text-lg font-semibold tracking-tight">Álbumes relacionados</h2>
              <Empty><EmptyHeader><EmptyTitle>No hay álbumes relacionados</EmptyTitle></EmptyHeader></Empty>
            </section>
          )}
        </>
      )}
    </main>
  );
}
