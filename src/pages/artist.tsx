/**
 * src/pages/artist.tsx
 * ===========================================================================
 * Página /artist?id=<browseId> — Detalle del artista (pantalla completa).
 *
 * Responsabilidad (SRP): orquestar la vista del artista: obtener los datos
 * con useArtistPage y renderizarlos por secciones. La petición HTTP vive en
 * src/service/artistPage.ts y la presentación de cada pieza en
 * src/components/catalog/*.
 *
 * Es una página a PANTALLA COMPLETA (fuera de MainLayout, como /search):
 * tiene su propio botón volver y no se renderiza la NavigationBar, por lo
 * que el FooterPlayer se apoya en el borde inferior (ver footer-player.tsx).
 *
 * Orden de la vista (estilo YouTube Music): hero con imagen + nombre arriba,
 * canciones, álbumes, sencillos y EPs, artistas relacionados y al final la
 * descripción breve del artista ("Acerca de").
 * ===========================================================================
 */

import { useEffect } from "react";
// useNavigate: botón volver (historial del navegador).
// useSearchParams: lee ?id=<browseId> de la URL.
import { Link, useNavigate, useSearchParams } from "react-router";
// Iconos (objetos de lucide-react, no strings).
import { ArrowLeft, ChevronRight, SearchX } from "lucide-react";

// Button de shadcn: botón volver del hero.
import { Button } from "@/components/ui/button";
// Empty: estados de error y artista no encontrado.
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
// Skeleton de shadcn: placeholders del hero y del contenido.
import { Skeleton } from "@/components/ui/skeleton";
// Sección reutilizable con scroll horizontal (título + riel).
import { CatalogSection, CatalogSectionHeading } from "@/components/catalog/catalog-section";
// Item de canción + skeleton (reproduce al click vía PlayerProvider).
import { SongItem, SongItemSkeleton } from "@/components/catalog/song-item";
// Item de álbum + skeleton (también renderiza Sencillos y EPs).
import { AlbumItem, AlbumItemSkeleton } from "@/components/catalog/album-item";
// Item de artista + skeleton (navega a /artist?id=...).
import { ArtistItem, ArtistItemSkeleton } from "@/components/catalog/artist-item";
// Imagen con caché + reintentos ante 429.
import { CachedImage } from "@/components/cached-image";
// Hook con los datos del artista (fetch + cancelación).
import useArtistPage from "@/hooks/useArtistPage";
import type { Artist } from "@/interface/artist";
import {
  isArtistMoreContentRequest,
  type ArtistMoreContentType,
} from "@/interface/artistMoreContent";
import {
  ARTIST_MORE_CONTENT_SECTIONS,
  getArtistMoreContentUrl,
} from "@/lib/artistMoreContentNavigation";

/** Cantidad de skeletons por lista/riel mientras llegan los datos. */
const SKELETON_COUNT = 6;
const {
  song: songSection,
  album: albumSection,
  singlesAndEps: singlesSection,
} = ARTIST_MORE_CONTENT_SECTIONS;

function ArtistMoreContentLink({
  type,
  descriptors,
}: {
  type: ArtistMoreContentType;
  descriptors: Artist["moreContent"];
}) {
  const descriptor = descriptors?.find(
    (entry) => isArtistMoreContentRequest(entry) && entry.type === type,
  );
  if (!descriptor) return null;

  return (
    <Button
      variant="ghost"
      size="icon"
      nativeButton={false}
      aria-label={ARTIST_MORE_CONTENT_SECTIONS[type].label}
      render={<Link to={getArtistMoreContentUrl(descriptor)} state={{ fromArtist: true }} />}
    >
      <ChevronRight aria-hidden="true" data-icon="inline-end" />
    </Button>
  );
}

/**
 * Skeleton completo de la página: hero + canciones + rieles con la misma
 * forma que el contenido real (evita saltos de layout).
 */
function ArtistPageSkeleton() {
  return (
    <>
      {/* Hero en placeholder. */}
      <Skeleton className="h-64 w-full rounded-none sm:h-80" />

      {/* Canciones: filas apiladas a ancho completo. */}
      <div className="flex flex-col gap-2 px-6">
        {Array.from({ length: SKELETON_COUNT }, (_, index) => (
          <SongItemSkeleton
            key={`artist-song-skeleton-${index}`}
            className="w-full"
          />
        ))}
      </div>

      {/* Álbumes: riel horizontal. */}
      <div className="px-6">
        <CatalogSection title={albumSection.title}>
          {Array.from({ length: SKELETON_COUNT }, (_, index) => (
            <AlbumItemSkeleton key={`artist-album-skeleton-${index}`} />
          ))}
        </CatalogSection>
      </div>

      {/* Artistas relacionados: riel horizontal. */}
      <div className="px-6">
        <CatalogSection title="Artistas relacionados">
          {Array.from({ length: SKELETON_COUNT }, (_, index) => (
            <ArtistItemSkeleton key={`artist-related-skeleton-${index}`} />
          ))}
        </CatalogSection>
      </div>
    </>
  );
}

/**
 * Página del artista: hero, canciones, álbumes, sencillos y EPs,
 * artistas relacionados y descripción breve.
 */
export default function ArtistPage() {
  // browseId del artista, leído de la URL (/artist?id=<browseId>).
  const [searchParams] = useSearchParams();
  const browseId = searchParams.get("id") ?? "";

  // Datos del artista + indicadores de carga y error.
  const { artist, isLoading, error } = useArtistPage({ browseId });

  // Historial del navegador: para el botón volver del hero.
  const navigate = useNavigate();

  // Al cambiar de artista (click en un artista relacionado) la página vuelve
  // al inicio: se evita ver la nueva página a media altura.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [browseId]);

  // Listas derivadas: opcionales en el contrato (vacías si no vienen).
  const songs = artist.songs ?? [];
  const albums = artist.albums ?? [];
  const singlesAndEps = artist.singlesAndEps ?? [];
  const relatedArtists = artist.relatedArtists ?? [];

  // El backend responde un Artist VACÍO cuando YouTube no entrega la página
  // (browseId inválido o no corresponde a un artista).
  const isNotFound = !error && !isLoading && !artist.name;

  // ===== Estados de error / no encontrado (sin contenido que renderizar) =====
  if (error || isNotFound) {
    return (
      <main className="flex min-h-svh w-full flex-col items-center justify-center gap-4 p-6">
        <Empty className="border-none">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchX />
            </EmptyMedia>
            <EmptyTitle>
              {error
                ? "No se pudieron obtener los datos del artista"
                : "Artista no encontrado"}
            </EmptyTitle>
            <EmptyDescription>
              {error
                ? "Revisa tu conexión e intenta de nuevo."
                : "Esta página de artista no está disponible."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>

        {/* Volver: fuera del hero para que siga accesible en el estado vacío. */}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Volver"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft />
        </Button>
      </main>
    );
  }

  return (
    // main: landmark único del documento (la página está fuera del layout).
    // pb-24: deja espacio para el FooterPlayer (apoyado en bottom-0 aquí).
    <main className="flex w-full flex-col gap-8 pb-24">
      {isLoading ? (
        // ===== Carga: hero + secciones en placeholder =====
        <ArtistPageSkeleton />
      ) : (
        <>
          {/* ===== Hero: banner + nombre + suscriptores ===== */}
          <section
            aria-label={`Artista ${artist.name}`}
            className="relative h-64 w-full overflow-hidden sm:h-80"
          >
            {/* Banner: imagen a ancho completo (object-cover recorta sin deformar). */}
            <CachedImage
              src={artist.thumbnail}
              alt=""
              className="size-full object-cover"
              errorImageUrl="/artist_96x96.png"
            />
            {/* Degradado: oscurece la base para que el texto sea legible. */}
            <div
              aria-hidden
              className="absolute inset-0 bg-gradient-to-t from-background via-background/50 to-transparent"
            />
            {/* Volver: flotante sobre el banner (pantalla completa, sin header). */}
            <Button
              variant="ghost"
              size="icon"
              aria-label="Volver"
              onClick={() => navigate(-1)}
              className="absolute bg-primary top-4 left-4 z-10"
            >
              <ArrowLeft className="size-6" />
            </Button>
            {/* Nombre + suscriptores superpuestos abajo a la izquierda. */}
            <div className="absolute inset-x-0 bottom-4 flex flex-col gap-1 px-6">
              <h1 className="text-3xl font-bold text-foreground">{artist.name}</h1>
              {artist.subscribers && (
                <p className="text-sm text-muted-foreground">
                  {artist.subscribers} seguidores
                </p>
              )}
            </div>
          </section>

          {/* ===== Canciones: lista vertical (reproducen al click) ===== */}
          {songs.length > 0 && (
            <section aria-label={songSection.title} className="flex flex-col gap-3 px-6">
              <CatalogSectionHeading
                title={songSection.title}
                action={<ArtistMoreContentLink type="song" descriptors={artist.moreContent} />}
              />
              <div className="flex flex-col gap-2">
                {songs.map((song, index) => (
                  <SongItem
                    key={`${song.videoId}-${index}`}
                    song={song}
                    useArtistPlaylist
                    className="w-full"
                  />
                ))}
              </div>
            </section>
          )}

          {/* ===== Álbumes: riel horizontal ===== */}
          {albums.length > 0 && (
            <div className="px-6">
              <CatalogSection
                title={albumSection.title}
                action={<ArtistMoreContentLink type="album" descriptors={artist.moreContent} />}
              >
                {albums.map((album, index) => (
                  <AlbumItem key={`${album.browseId}-${index}`} album={album} />
                ))}
              </CatalogSection>
            </div>
          )}

          {/* ===== Sencillos y EPs: riel horizontal ===== */}
          {singlesAndEps.length > 0 && (
            <div className="px-6">
              <CatalogSection
                title={singlesSection.title}
                action={<ArtistMoreContentLink type="singlesAndEps" descriptors={artist.moreContent} />}
              >
                {/* El backend entrega los sencillos con subtitle; se mapean a
                    la forma de Album (subtitle → año) para reutilizar
                    AlbumItem, igual que la búsqueda reutiliza playlists. */}
                {singlesAndEps.map((single, index) => (
                  <AlbumItem
                    key={`${single.browseId}-${index}`}
                    album={{
                      browseId: single.browseId,
                      title: single.title,
                      year: single.subtitle,
                      thumbnail: single.thumbnail,
                    }}
                  />
                ))}
              </CatalogSection>
            </div>
          )}

          {/* ===== Artistas relacionados: riel horizontal (navegan al click) ===== */}
          {relatedArtists.length > 0 && (
            <div className="px-6">
              <CatalogSection title="Artistas relacionados">
                {relatedArtists.map((related, index) => (
                  <ArtistItem
                    key={`${related.browseId}-${index}`}
                    artist={related}
                  />
                ))}
              </CatalogSection>
            </div>
          )}

          {/* ===== Acerca de: descripción breve del artista ===== */}
          {artist.description && (
            <section aria-label="Acerca de" className="flex flex-col gap-2 px-6">
              <h2 className="text-lg font-semibold tracking-tight">Acerca de</h2>
              {/* whitespace-pre-line: conserva los saltos del texto original. */}
              <p className="text-sm text-muted-foreground whitespace-pre-line">
                {artist.description}
              </p>
            </section>
          )}
        </>
      )}
    </main>
  );
}
