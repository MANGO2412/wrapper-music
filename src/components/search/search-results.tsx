/**
 * src/components/search/search-results.tsx
 * ===========================================================================
 * Vista de resultados de búsqueda con filtros (Tabs).
 *
 * Responsabilidad (SRP): componer la vista de resultados: tabs de filtros,
 * render de cada contenido según su tipo, loader, estado vacío y paginación.
 * La petición HTTP vive en src/service/searchResults.ts y el estado en
 * src/hooks/useSearchResults.ts.
 * ===========================================================================
 */

import { useState } from "react";

// Button de shadcn para la paginación ("Cargar más").
import { Button } from "@/components/ui/button";
// Tabs de shadcn (Base UI): filtros con variante "line".
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
// Empty: estados de error y sin resultados.
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
// Componentes de catálogo que renderizan cada tipo de contenido.
import { SongItem, SongItemSkeleton } from "@/components/catalog/song-item";
import { AlbumItem, AlbumItemSkeleton } from "@/components/catalog/album-item";
import {
  ArtistItem,
  ArtistItemSkeleton,
} from "@/components/catalog/artist-item";
// Filtros (datos) y clave por defecto.
import {
  ALBUMS_FILTER,
  DEFAULT_FILTER_KEY,
  SEARCH_FILTERS,
  SONGS_FILTER,
} from "@/lib/searchFilters";
// Hook con los resultados (fetch + abort + paginación).
import useSearchResults from "@/hooks/useSearchResults";
// Contrato del contenido de un resultado (unión discriminada).
import type { SearchContent } from "@/interface/searchResults";
// Icono para los estados vacíos.
import { SearchX } from "lucide-react";

// Props de la vista: el query de la URL.
interface SearchResultsProps {
  /** Texto buscado (viene de /search?query=...). */
  query: string;
}

// Cantidad de skeletons mientras se obtiene la primera página.
const SKELETON_COUNT = 6;

// Layout de canciones: filas apiladas a ancho completo.
const SONGS_LAYOUT_CLASS = "flex flex-col gap-2";

// Layout de álbumes/artistas: grid responsivo de tarjetas a ancho completo.
const GRID_LAYOUT_CLASS =
  "grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-4";

/**
 * Clave estable de una fila: tipo + identificador del contenido.
 */
function getContentKey(content: SearchContent, index: number): string {
  const identifier =
    content.type === "song"
      ? content.song.videoId
      : content.type === "album"
        ? content.album.browseId
        : content.type === "artist"
          ? content.artist.browseId
          : content.playlist.browseId;

  // Fallback al índice si el identificador viene vacío.
  return `${content.type}-${identifier || index}`;
}

/**
 * Renderiza un resultado según su tipo (unión discriminada).
 */
function SearchContentItem({ content }: { content: SearchContent }) {
  switch (content.type) {
    case "song":
      // Fila a ancho completo (con botón ⋮ y su sheet de opciones).
      return <SongItem song={content.song} className="w-full" />;
    case "album":
      return <AlbumItem album={content.album} className="w-full" />;
    case "artist":
      return <ArtistItem artist={content.artist} className="w-full" />;
    case "playlist":
      // El backend mapea las playlists a Album: se reutiliza AlbumItem.
      return <AlbumItem album={content.playlist} className="w-full" navigable={false} />;
  }
}

/**
 * Placeholders con la forma del filtro activo.
 */
function SearchResultsSkeleton({ filterKey }: { filterKey: string }) {
  // Canciones: filas apiladas.
  if (filterKey === SONGS_FILTER) {
    return (
      <div className={SONGS_LAYOUT_CLASS}>
        {Array.from({ length: SKELETON_COUNT }, (_, index) => (
          <SongItemSkeleton
            key={`search-song-skeleton-${index}`}
            className="w-full"
          />
        ))}
      </div>
    );
  }

  // Álbumes o artistas: grid de tarjetas.
  const SkeletonCard =
    filterKey === ALBUMS_FILTER ? AlbumItemSkeleton : ArtistItemSkeleton;

  return (
    <div className={GRID_LAYOUT_CLASS}>
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <SkeletonCard key={`search-card-skeleton-${index}`} className="w-full" />
      ))}
    </div>
  );
}

/**
 * Vista de resultados: filtros + contenido.
 */
export function SearchResults({ query }: SearchResultsProps) {
  // Filtro activo (por defecto: canciones).
  const [selectedFilterKey, setSelectedFilterKey] =
    useState<string>(DEFAULT_FILTER_KEY);

  return (
    <section className="flex flex-col gap-4">
      {/* Filtros: Tabs con variante line. TabsTrigger siempre dentro de TabsList. */}
      <Tabs value={selectedFilterKey} onValueChange={setSelectedFilterKey}>
        <TabsList variant="line">
          {SEARCH_FILTERS.map((filter) => (
            <TabsTrigger key={filter.filterKey} value={filter.filterKey}>
              {filter.name}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <SearchFilterResults
        key={JSON.stringify([query.trim(), selectedFilterKey])}
        query={query}
        selectedFilterKey={selectedFilterKey}
      />
    </section>
  );
}

function SearchFilterResults({ query, selectedFilterKey }: SearchResultsProps & { selectedFilterKey: string }) {
  // Token de la página siguiente (paginación). undefined = primera página.
  const [continuationToken, setContinuationToken] = useState<
    string | undefined
  >(undefined);

  const { contents, nextToken, isLoading, error, hasLoaded } =
    useSearchResults({ query, selectedFilterKey, continuationToken });

  const isSongsFilter = selectedFilterKey === SONGS_FILTER;
  const hasContents = contents.length > 0;
  const isFirstPageLoading = isLoading && !hasLoaded;

  return (
    <>
      {/* Loader: skeleton con la forma del tab activo mientras se pide su
          primera página (también al cambiar de filtro). */}
      {isFirstPageLoading && (
        <SearchResultsSkeleton filterKey={selectedFilterKey} />
      )}

      {/* Error (solo si no hay contenido que mostrar). */}
      {hasLoaded && error && !hasContents && (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchX />
            </EmptyMedia>
            <EmptyTitle>No se pudieron obtener los resultados</EmptyTitle>
            <EmptyDescription>
              Revisa tu conexión e intenta de nuevo.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {/* Sin resultados para el filtro activo. */}
      {hasLoaded && !error && !hasContents && (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchX />
            </EmptyMedia>
            <EmptyTitle>Sin resultados</EmptyTitle>
            <EmptyDescription>
              Prueba con otro término o cambia el filtro.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {/* Resultados: canciones en filas; álbumes/artistas en grid. Se ocultan
          mientras se carga la primera página del tab activo. */}
      {hasContents && !isFirstPageLoading && (
        <>
          <div
            className={isSongsFilter ? SONGS_LAYOUT_CLASS : GRID_LAYOUT_CLASS}
          >
            {contents.map((content, index) => (
              <SearchContentItem
                key={getContentKey(content, index)}
                content={content}
              />
            ))}
          </div>

          {/* Paginación: pide la siguiente página con el nextToken. */}
          {nextToken && (
            <Button
              variant="outline"
              className="self-center"
              disabled={isLoading}
              onClick={() => setContinuationToken(nextToken)}
            >
              {isLoading ? "Cargando..." : "Cargar más"}
            </Button>
          )}
        </>
      )}
    </>
  );
}
