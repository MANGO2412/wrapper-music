/**
 * src/pages/search.tsx
 * ===========================================================================
 * Página /search — búsqueda de contenido (pantalla completa).
 *
 * Responsabilidad (SRP): orquestar la vista de búsqueda según la URL:
 * - /search                → input + sugerencias recomendadas en vivo.
 * - /search?query=valor    → input + resultados con filtros.
 *
 * Al presionar Enter en el input o hacer clic en una sugerencia se navega a
 * /search?query=..., que activa la vista de resultados (SearchResults).
 * La petición de sugerencias vive en src/service/searchSuggestions.ts y la de
 * resultados en src/service/searchResults.ts.
 * ===========================================================================
 */

import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
// useNavigate: historial del navegador para volver a la página anterior.
// useSearchParams: lee/escribe el query de la URL (/search?query=...).
import { useLocation, useNavigate, useSearchParams } from "react-router";
// Iconos de lucide-react (objetos, no strings).
import { ArrowLeft, ArrowUpRight, RotateCcwClock, Search, X } from "lucide-react";

// Input Group de shadcn: input con addons/botones integrados.
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
// Item de shadcn: fila de la lista de sugerencias.
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
// Skeleton: placeholder de carga (regla del skill: no divs animate-pulse).
import { Skeleton } from "@/components/ui/skeleton";
// Empty: estado de error.
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
// Vista de resultados con filtros (tabs).
import { SearchResults } from "@/components/search/search-results";
import { useAuth } from "@/context/auth-context";
// Hook con las sugerencias recomendadas (debounce + fetch).
import useSearchSuggestions from "@/hooks/useSearchSuggestions";
import { normalizeSearchTerm, searchHistoryRepository } from "@/lib/customPlaylistRepository";

// Cantidad de skeletons mientras se obtienen las sugerencias.
const SKELETON_COUNT = 6;
const VISIBLE_HISTORY_LIMIT = 8;

/**
 * Placeholder con la misma forma que una fila de sugerencia real.
 */
function SearchSuggestionSkeleton() {
  return (
    <Item>
      <ItemMedia variant="icon">
        <Skeleton className="size-4" />
      </ItemMedia>
      <ItemContent>
        <Skeleton className="h-4 w-2/3" />
      </ItemContent>
      <ItemActions>
        <Skeleton className="size-4" />
      </ItemActions>
    </Item>
  );
}

/**
 * Vista de búsqueda: sugerencias (sin query) o resultados (con query).
 */
export default function SearchPage() {
  // Query activo leído de la URL (/search?query=...).
  const [searchParams] = useSearchParams();
  const query = searchParams.get("query") ?? "";
  const hasQuery = query.trim().length > 0;
  const location = useLocation();
  const navigationDraft: unknown = location.state?.searchDraft;
  const searchDraft =
    !hasQuery && typeof navigationDraft === "string" ? navigationDraft : undefined;
  const { session } = useAuth();
  const accountId = session?.user.id;

  const initialQuery = searchDraft ?? query;
  const [inputSeed, setInputSeed] = useState(initialQuery);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  if (inputSeed !== initialQuery) {
    setInputSeed(initialQuery);
    setSearchQuery(initialQuery);
  }

  const history = useLiveQuery(async () => {
    if (!accountId) return;
    const entries = await searchHistoryRepository.list(accountId).catch(() => []);
    return { accountId, entries };
  }, [accountId]);
  const activeHistory = history?.accountId === accountId ? history?.entries : undefined;
  const filter = normalizeSearchTerm(searchQuery);
  const recent = activeHistory?.filter(({ key }) => key.includes(filter)).slice(0, VISIBLE_HISTORY_LIMIT) ?? [];

  // Sugerencias en vivo: solo se consultan en la vista sin query.
  const {
    suggestions,
    isLoading,
    error,
  } = useSearchSuggestions({
    searchQuery: hasQuery ? "" : searchQuery,
  });

  const knownTerms = new Set(activeHistory?.map(({ key }) => key));
  const freshSuggestions = new Map<string, string>();
  if (!accountId || activeHistory) {
    for (const suggestion of suggestions) {
      const key = normalizeSearchTerm(suggestion);
      if (key && !knownTerms.has(key) && !freshSuggestions.has(key)) freshSuggestions.set(key, suggestion);
    }
  }
  const rows = [
    ...recent.map(({ key, text }) => ({ key, text, fromHistory: true })),
    ...Array.from(freshSuggestions, ([key, text]) => ({ key, text, fromHistory: false })),
  ];

  const navigate = useNavigate();

  /**
   * Navega a la vista de resultados. Sin texto vuelve a /search (sugerencias).
   */
  function navigateToResults(value: string) {
    const normalizedValue = value.trim();

    if (!normalizedValue) {
      navigate("/search");
      return;
    }

    if (accountId) {
      void searchHistoryRepository.record(accountId, normalizedValue).catch(() => {
        console.warn("No se pudo guardar la búsqueda en el historial local.");
      });
    }
    navigate(`/search?query=${encodeURIComponent(normalizedValue)}`);
  }

  /** Enter en el input: navega a los resultados del texto escrito. */
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigateToResults(searchQuery);
  }

  /**
   * Botón X: limpia el input y, si había resultados activos, vuelve a la
   * vista de sugerencias (/search sin query).
   */
  function handleClear() {
    setSearchQuery("");

    if (hasQuery) {
      navigate("/search");
    }
  }

  return (
    // main: landmark de contenido principal. Mismo ancho máximo que el catálogo.
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4">
      {/* h1 oculto visualmente: da un título accesible a la página. */}
      <h1 className="sr-only">Búsqueda</h1>

      {/* Form: Enter en el input dispara la navegación a los resultados. */}
      <form onSubmit={handleSubmit}>
        <InputGroup>
          {/* Input controlado; autoFocus para escribir de inmediato. */}
          <InputGroupInput
            value={searchQuery}
            onClick={() => {
              if (hasQuery) {
                navigate("/search", { state: { searchDraft: searchQuery } });
              }
            }}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Buscar canciones, artistas, álbumes..."
            aria-label="Buscar"
            autoFocus
          />
          {/* Botón volver: addon visual al inicio (align inline-start). */}
          <InputGroupAddon>
            <InputGroupButton
              size="icon-sm"
              onClick={() => navigate("/home")}
              aria-label="Volver a la página anterior"
            >
              <ArrowLeft />
            </InputGroupButton>
          </InputGroupAddon>
          {/* Botón limpiar: solo aparece cuando hay texto. */}
          {searchQuery && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                size="icon-sm"
                onClick={handleClear}
                aria-label="Limpiar búsqueda"
              >
                <X />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
      </form>

      {/* Con query en la URL → resultados con filtros. La key remonta la
          vista al cambiar de búsqueda (reinicia filtro y paginación). */}
      {hasQuery ? (
        <SearchResults key={query} query={query} />
      ) : (
        <>
          {/* Lista de sugerencias: icono | valor | icono (clic → resultados). */}
          {rows.length > 0 && (
            <ItemGroup>
              {rows.map(({ key, text, fromHistory }) => (
                <Item
                  key={key}
                  // Fila semántica pulsable: navega a los resultados.
                  render={
                    <button
                      type="button"
                      onClick={() => navigateToResults(text)}
                    />
                  }
                  className="w-full cursor-pointer text-left hover:bg-muted"
                >
                  <ItemMedia variant="icon">
                    <Search className="text-muted-foreground" />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle>
                      {fromHistory && <span className="sr-only">Búsqueda reciente: </span>}
                      {text}
                    </ItemTitle>
                  </ItemContent>
                  <ItemActions>
                    {fromHistory
                      ? <RotateCcwClock aria-hidden="true" className="size-4 text-muted-foreground" />
                      : <ArrowUpRight aria-hidden="true" className="size-4 text-muted-foreground" />}
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          )}

          {isLoading && (
            <ItemGroup>
              {Array.from({ length: SKELETON_COUNT }, (_, index) => (
                <SearchSuggestionSkeleton key={`suggestion-skeleton-${index}`} />
              ))}
            </ItemGroup>
          )}

          {/* Estado de error: solo si no hay sugerencias que mostrar. */}
          {error && rows.length === 0 && (!accountId || activeHistory) && (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Search />
                </EmptyMedia>
                <EmptyTitle>No se pudieron obtener las sugerencias</EmptyTitle>
                <EmptyDescription>
                  Revisa tu conexión e intenta de nuevo.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </>
      )}
    </main>
  );
}
