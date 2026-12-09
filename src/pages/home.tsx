/**
 * src/pages/home.tsx
 * ===========================================================================
 * Página /home — Catálogo principal de la aplicación (página Music).
 *
 * Responsabilidad (SRP): orquestar el catálogo: obtener los datos
 * relacionados con el hook useRelatedPage y renderizarlos por categorías.
 * La presentación de cada elemento vive en src/components/catalog/*.
 * ===========================================================================
 */

// Hook que obtiene canciones/álbumes/artistas relacionados de YouTube Music.
import useRelatedPage from "@/hooks/useRelatedPage";
// Sección reutilizable con scroll horizontal (título + riel).
import { CatalogSection } from "@/components/catalog/catalog-section";
// Item de canción + su skeleton de carga.
import { SongItem, SongItemSkeleton } from "@/components/catalog/song-item";
// Item de álbum + su skeleton de carga.
import { AlbumItem, AlbumItemSkeleton } from "@/components/catalog/album-item";
// Item de artista + su skeleton de carga.
import { ArtistItem, ArtistItemSkeleton } from "@/components/catalog/artist-item";

// Cantidad de skeletons por sección mientras la lista está vacía.
const SKELETON_COUNT = 5;

/**
 * Página de inicio: catálogo de selección rápida, álbumes y artistas.
 */
export default function Home() {
  // Hook con la llamada exacta requerida: datos relacionados al video
  // "K1FlAphL2p8" de YouTube Music.
  const { relatedAlbums, relatedSongs, relatedArtists } = useRelatedPage({
    videoid: "K1FlAphL2p8",
  });

  // El hook entrega las canciones agrupadas (Song[][]); el catálogo las
  // necesita como lista plana (Song[]) para renderizarlas una por una.
  const songs = relatedSongs ?? [];

  // Render principal: tres categorías del catálogo.
  return (
    // main: landmark de contenido principal (único del documento). max-w-5xl:
    // ancho del catálogo centrado; gap-8 separa las secciones entre sí.
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 p-6">
      {/* Categoría 1: selección rápida de canciones. */}
      <CatalogSection title="Selección rápida">
        {/* Si hay datos → items reales; si no → skeletons de carga. */}
           {songs.length > 0
          ? songs.map((song, index) => (
              // key estable: videoId único por canción.
             <div className="flex flex-wrap gap-4 w-120 " key={`song-group-${index}`} >
              {song.map((s)=><SongItem key={s.videoId} song={s} />)}
             </div>
            ))
          : Array.from({ length: SKELETON_COUNT }, (_, index) => (
              // key numérica: los skeletons no tienen identificador propio.
              <div className="flex flex-wrap gap-4 w-120 "  key={`song-skeleton-${index}`}>
              {Array.from({ length: SKELETON_COUNT }, (_, index) => (
                <SongItemSkeleton key={`song-skeleton-${index}`} />
              ))}
              </div>
            ))}
      </CatalogSection>

      {/* Categoría 2: álbumes relacionados. */}
      <CatalogSection title="Álbumes relacionados">
        {relatedAlbums?.length
          ? relatedAlbums.map((album) => (
              // key estable: browseId único por álbum.
              <AlbumItem key={album.browseId} album={album} />
            ))
          : Array.from({ length: SKELETON_COUNT }, (_, index) => (
              <AlbumItemSkeleton key={`album-skeleton-${index}`} />
            ))}
      </CatalogSection>

      {/* Categoría 3: artistas relacionados. */}
      <CatalogSection title="Artistas relacionados">
        {relatedArtists?.length
          ? relatedArtists.map((artist) => (
              // key estable: browseId único por artista.
              <ArtistItem key={artist.browseId} artist={artist} />
            ))
          : Array.from({ length: SKELETON_COUNT }, (_, index) => (
              <ArtistItemSkeleton key={`artist-skeleton-${index}`} />
            ))}
      </CatalogSection>
    </main>
  );
}
