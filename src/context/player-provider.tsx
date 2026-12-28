/**
 * src/context/player-provider.tsx
 * ===========================================================================
 * Provider global del reproductor de audio (Web Audio API nativa) y de la
 * cola de reproducción.
 *
 * Gestiona el audio activo, la precarga de la siguiente pista, la cola de
 * reproducción, la caché de streams y el estado que consume la UI.
 *
 * Al montarse en App.tsx (fuera de las rutas), el audio sigue sonando aunque
 * el drawer se cierre o el usuario navegue entre páginas.
 * ===========================================================================
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { liveQuery } from "dexie";

import {
  PlaybackDebugContext,
  PlayerContext,
  type AudioSource,
  type PlayerContextValue,
} from "@/context/player-context";
// Servicios HTTP (stream y playlist) — el provider es su único consumidor.
import { getSongPlaylist } from "@/service/songPlaylist";
import { getSongPlaybackFailure, getSongStream } from "@/service/songStream";
import { customPlaylistService } from "@/service/customPlaylist";
import { ContinuousAudio, supportsContinuousAudio, type ContinuousQueue } from "@/lib/continuous-audio";
import { fetchAndCacheImage } from "@/lib/imageCache";
import { isTransientPlaybackError, playbackErrorLabel } from "@/lib/playback-request";
import {
  PLAYBACK_DEBUG_KEY,
  PLAYBACK_SESSION_KEY,
  readPlaybackDebug,
  readPlaybackSnapshot,
  writeLocalPlaybackData,
  type PlaybackSnapshot,
} from "@/lib/playback-storage";
// Tipos de la playlist y de la canción.
import type { PlaylistItem } from "@/interface/songPlaylist";
import type { Song } from "@/interface/song";

/** Nombres de los artistas separados por coma (metadatos). */
function getArtistNames(song: Song): string {
  return song.artist.map((artist) => artist.name).join(", ");
}

function createQueueItem(song: Song, index: number, queuedManually = false): PlaylistItem {
  return { index, params: "", playlistId: song.playlistId ?? "", song, queuedManually };
}

function reorderLocalQueue(queue: PlaylistItem[], savedTracks: PlaylistItem[]) {
  const order = new Map(savedTracks.map(({ song }, index) => [song.videoId, index]));
  const isReorderable = (item: PlaylistItem) => !item.queuedManually && order.has(item.song.videoId);
  const sorted = queue.filter(isReorderable).sort((a, b) => order.get(a.song.videoId)! - order.get(b.song.videoId)!);
  let sortedIndex = 0;
  return queue.map((item) => isReorderable(item) ? sorted[sortedIndex++] : item);
}

function getDiagnosticTrackId(videoId: string): string {
  return /^[A-Za-z0-9_-]{1,64}$/.test(videoId) ? videoId : "no disponible";
}

function formatDiagnosticSeconds(seconds: number): string {
  if (Number.isFinite(seconds)) return `${seconds.toFixed(2)} s`;
  return seconds === Infinity ? "infinita" : "no disponible";
}

type AutoAdvance = "foreground" | "background";
type TrackFailure = "blocked" | "unsupported";
type DurationDiagnosticEvent = "loadedmetadata" | "durationchange" | "activación precargada";

interface TrackTransition {
  song: Song;
  autoAdvance: AutoAdvance | null;
  resumeAt: number | null;
  source: AudioSource | null;
  shouldPlay: boolean;
  playAttempt: Promise<void> | null;
  retryOnPlay: boolean;
}

interface PreparedTrack {
  playlist: PlaylistItem[];
  index: number;
  videoId: string;
  audio: HTMLAudioElement;
  url: string | null;
  thumbnail?: Blob;
  status: "pending" | "ready" | "failed";
  attempt: 1 | 2;
}

interface PlaybackAudioSession {
  type: string;
}

interface StartTrackOptions {
  isRetry?: boolean;
  direct?: boolean;
  shouldPlay?: boolean;
}

const localAudioUrls = new WeakMap<HTMLAudioElement, string>();

function revokeLocalAudioUrl(audio: HTMLAudioElement) {
  const url = localAudioUrls.get(audio);
  if (url) {
    URL.revokeObjectURL(url);
    localAudioUrls.delete(audio);
  }
}

function assignAudioSource(audio: HTMLAudioElement, url: string) {
  revokeLocalAudioUrl(audio);
  if (url.startsWith("blob:")) localAudioUrls.set(audio, url);
  audio.src = url;
}

function releaseAudioSource(audio: HTMLAudioElement) {
  if (!audio.hasAttribute("src")) return;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  revokeLocalAudioUrl(audio);
}

async function findLocalMedia(videoId: string) {
  try {
    return await customPlaylistService.getMedia(videoId);
  } catch {
    return undefined;
  }
}

const LOCAL_ARTWORK_FALLBACK: MediaImage = {
  src: "/song_300x300.png",
  type: "image/png",
  sizes: "300x300",
};

async function prepareLocalArtwork(thumbnail: Blob): Promise<MediaImage[]> {
  const type = "image/jpeg";
  const url = URL.createObjectURL(thumbnail);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context || !image.naturalWidth || !image.naturalHeight) {
      throw new Error("Could not prepare local artwork");
    }

    // Chromium's system and toolbar controls prefer different artwork sizes.
    return [150, 512].map((size) => {
      canvas.width = canvas.height = size;
      const scale = size / Math.max(image.naturalWidth, image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      context.fillStyle = "#000";
      context.fillRect(0, 0, size, size);
      context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
      return { src: canvas.toDataURL(type, 0.85), type, sizes: `${size}x${size}` };
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface CachedArtwork {
  image?: MediaImage;
  ready: Promise<MediaImage | undefined>;
}

function artworkSource(src: string): MediaImage | undefined {
  if (!src) return;
  try {
    const url = new URL(src, document.baseURI);
    if (!["http:", "https:", "blob:", "data:"].includes(url.protocol)) return;
    const type = /^data:(image\/[\w.+-]+)[;,]/i.exec(src)?.[1];
    return { src: url.href, ...(type && { type }) };
  } catch {
    return undefined;
  }
}

function setMediaPositionState(state?: MediaPositionState) {
  const mediaSession = navigator.mediaSession;
  if (typeof mediaSession?.setPositionState !== "function") return false;
  mediaSession.setPositionState(state);
  return true;
}

function trackTiming(audio: HTMLAudioElement, continuous: ContinuousAudio | null) {
  const range = continuous?.current;
  if (!range) return { position: audio.currentTime, duration: audio.duration, start: 0 };
  const duration = range.end - range.start;
  return { position: Math.min(duration, Math.max(0, audio.currentTime - range.start)), duration, start: range.start };
}

/**
 * Provider global del reproductor.
 * Montar una sola vez en la raíz de la app (App.tsx).
 */
export function PlayerProvider({ children }: { children: ReactNode }) {
  const [restoredSession] = useState(readPlaybackSnapshot);
  const [audioElements] = useState(() => {
    const element = new Audio();
    element.loop = restoredSession?.looping ?? false;
    return [element, new Audio()] as const;
  });
  const activeAudio = useRef<HTMLAudioElement>(audioElements[0]);
  const playingAudio = useRef<HTMLAudioElement | null>(null);
  const preparedTrack = useRef<PreparedTrack | null>(null);
  const [continuousEnabled] = useState(supportsContinuousAudio);
  const continuous = useRef<ContinuousAudio | null>(null);
  const remoteQueue = useRef<ContinuousQueue | undefined>(undefined);
  const recoverContinuous = useRef<(session: ContinuousAudio, position?: number, shouldPlay?: boolean) => void>(() => {});
  const remoteArtwork = useRef(new Map<string, CachedArtwork>());
  const refreshRemoteArtwork = useRef<(() => void) | null>(null);

  // Estados expuestos a la UI.
  const [isPlaying, setIsPlaying] = useState(false);
  const [isFinish, setIsFinish] = useState(restoredSession?.finished ?? false);
  const [isLooping, setIsLooping] = useState(restoredSession?.looping ?? false);
  const [currentTime, setCurrentTime] = useState(restoredSession?.position ?? 0);
  const [duration, setDuration] = useState(restoredSession?.duration ?? 0);
  const [playbackIssue, setPlaybackIssue] = useState<PlayerContextValue["playbackIssue"]>(null);
  const playStartedAt = useRef<number | null>(null);

  // Cola de reproducción y pista actual.
  const [playlist, setPlaylist] = useState<PlaylistItem[]>(restoredSession?.playlist ?? []);
  const playlistRef = useRef(playlist);
  const replacePlaylist = useCallback((items: PlaylistItem[]) => {
    playlistRef.current = items;
    setPlaylist(items);
  }, []);
  const [currentTrack, setCurrentTrack] = useState<Song | null>(restoredSession?.track ?? null);
  const [albumBrowseId, setAlbumBrowseId] = useState<string | null>(restoredSession?.albumBrowseId ?? null);
  const [customPlaylistId, setCustomPlaylistId] = useState(restoredSession?.customPlaylistId);
  const activeCustomPlaylist = useRef(restoredSession?.customPlaylistId);

  const selectCustomPlaylist = useCallback((id?: string) => {
    activeCustomPlaylist.current = id;
    setCustomPlaylistId(id);
  }, []);

  // Apertura global de la vista de reproducción (fullscreen).
  const [isPlayerViewOpen, setIsPlayerViewOpen] = useState(false);

  // Índice de la pista actual dentro de la playlist.
  const [currentTrackIndex, setCurrentTrackIndex] = useState(restoredSession?.index ?? 0);
  // La referencia identifica la solicitud vigente y permite deduplicarla.
  const playlistRequestRef = useRef<{
    videoid: string;
    playlistId?: string;
    queuedSongs?: Song[];
  } | null>(null);
  // Caché de streams: videoId → url (evita re-fetch en next/previous).
  const streamCache = useRef(new Map<string, string>());
  const streamRequestsInFlight = useRef(new Map<string, Promise<string>>());
  const rejectedSource = useRef<{ videoId: string; url: string } | null>(null);
  // Identifica la pista cargada y descarta streams de selecciones anteriores.
  const loadedVideoId = useRef<string | null>(null);
  const streamRequest = useRef(0);
  const audioSourceVersion = useRef(0);
  const trackTransition = useRef<TrackTransition | null>(null);
  const recovery = useRef<AbortController | null>(null);
  const retriedTrack = useRef(false);
  const retryTrack = useRef<(song: Song, position: number) => void>(() => {});
  const pauseRequested = useRef(false);
  const snapshotRef = useRef<PlaybackSnapshot | null>(restoredSession);
  const awaitingRestore = useRef(restoredSession !== null);
  const lastSavedAt = useRef(0);
  const lastMediaPositionAt = useRef(-Infinity);
  const [debugEvents, setDebugEvents] = useState(readPlaybackDebug);
  const debugEventsRef = useRef(debugEvents);
  const durationDiagnostics = useRef<Partial<Record<DurationDiagnosticEvent | "mediaSession", string>>>({});
  const firstProgressAfterPlaying = useRef<number | null>(null);
  const audioSessionOverride = useRef<{
    session: PlaybackAudioSession;
    previousType: string;
  } | null>(null);

  // Referencias "latest" para listeners/MediaSession: permiten usar la versión
  // más reciente de next/previous sin volver a registrar los handlers.
  const advanceTrackRef = useRef<(autoAdvance: AutoAdvance | null) => void>(
    () => {},
  );
  const previousTrackRef = useRef<() => void>(() => {});

  const recordPlaybackEvent = useCallback((event: string) => {
    if (debugEventsRef.current === null) return;

    const time = new Date().toISOString();
    const next = [...debugEventsRef.current.slice(-59), `${time} [${document.visibilityState}] ${event}`];
    debugEventsRef.current = next;
    writeLocalPlaybackData(PLAYBACK_DEBUG_KEY, next);
    setDebugEvents(next);
  }, []);

  const recordAudioDuration = useCallback((event: DurationDiagnosticEvent, audio: HTMLAudioElement) => {
    if (debugEventsRef.current === null) return;

    const videoId = loadedVideoId.current;
    const transitionSong = trackTransition.current?.song;
    const song = transitionSong?.videoId === videoId ? transitionSong : snapshotRef.current?.track;
    const catalogDuration = song?.videoId === videoId && typeof song.duration === "string" &&
      /^\d{1,3}(?::[0-5]\d){1,2}$/.test(song.duration) ? song.duration : "no disponible";
    const track = getDiagnosticTrackId(videoId ?? "");
    const duration = formatDiagnosticSeconds(audio.duration);
    const signature = `${streamRequest.current}/${track}/${duration}/${catalogDuration}`;
    if (durationDiagnostics.current[event] === signature) return;

    durationDiagnostics.current[event] = signature;
    recordPlaybackEvent(`Duración del audio · ${event} · pista=${track} · audio=${duration} · catálogo=${catalogDuration}`);
  }, [recordPlaybackEvent]);

  const savePlaybackSnapshot = useCallback(() => {
    const snapshot = snapshotRef.current;
    if (!snapshot) return;

    const audio = activeAudio.current;
    const transition = trackTransition.current;
    const sourceMatches = (!transition || transition.source !== null) &&
      loadedVideoId.current === snapshot.track.videoId &&
      audio.readyState >= audio.HAVE_METADATA;
    const timing = trackTiming(audio, continuous.current);
    const position = sourceMatches && Number.isFinite(timing.position)
      ? timing.position
      : snapshot.position;
    const duration = sourceMatches && Number.isFinite(timing.duration)
      ? timing.duration
      : snapshot.duration;
    const next = { ...snapshot, position, duration };
    snapshotRef.current = next;
    writeLocalPlaybackData(PLAYBACK_SESSION_KEY, next);
    lastSavedAt.current = Date.now();
  }, []);

  useLayoutEffect(() => {
    if (!currentTrack) return;

    const previous = snapshotRef.current;
    const sameTrack = previous?.track.videoId === currentTrack.videoId &&
      previous.index === currentTrackIndex;
    snapshotRef.current = {
      track: currentTrack,
      playlist,
      index: currentTrackIndex,
      albumBrowseId,
      customPlaylistId,
      position: sameTrack ? previous.position : 0,
      duration: sameTrack ? previous.duration : 0,
      finished: isFinish,
      looping: isLooping,
    };
    savePlaybackSnapshot();
  }, [albumBrowseId, currentTrack, currentTrackIndex, customPlaylistId, isFinish, isLooping, playlist, savePlaybackSnapshot]);

  useEffect(() => {
    if (debugEventsRef.current !== null) {
      const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      const { wasDiscarded } = document as Document & { wasDiscarded?: boolean };
      recordPlaybackEvent(`Arranque ${performance.timeOrigin} · ${navigation?.type ?? "sin tipo"}${
        wasDiscarded === undefined ? "" : ` · descartada=${wasDiscarded}`
      } · sesión ${snapshotRef.current ? "restaurada en pausa" : "vacía"} · modo ${continuousEnabled ? "MediaSource disponible" : "directo"}`);
    }

    const handleVisibility = () => {
      if (document.hidden) savePlaybackSnapshot();
      recordPlaybackEvent("Cambio de visibilidad");
    };
    const handlePageHide = (event: PageTransitionEvent) => {
      savePlaybackSnapshot();
      recordPlaybackEvent(`pagehide · bfcache=${event.persisted}`);
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [continuousEnabled, recordPlaybackEvent, savePlaybackSnapshot]);

  const activatePlaybackAudioSession = useCallback(() => {
    if (audioSessionOverride.current) return;

    const { audioSession: session } = navigator as Navigator & {
      audioSession?: PlaybackAudioSession;
    };
    if (!session || session.type === "playback") return;

    try {
      const previousType = session.type;
      session.type = "playback";
      audioSessionOverride.current = { session, previousType };
    } catch (error) {
      console.warn("Could not configure Audio Session for playback:", error);
    }
  }, []);

  const releasePlaybackAudioSession = useCallback(() => {
    const override = audioSessionOverride.current;
    audioSessionOverride.current = null;
    if (override?.session.type !== "playback") return;

    try {
      override.session.type = override.previousType;
    } catch (error) {
      console.warn("Could not restore Audio Session:", error);
    }
  }, []);

  const syncMediaPlaybackState = useCallback(() => {
    if (!("mediaSession" in navigator)) return;

    const { mediaSession } = navigator;
    const audio = activeAudio.current;
    const isPlaying = !audio.paused && !audio.ended;
    const idleState = mediaSession.metadata ? "paused" : "none";
    const playbackState = isPlaying ? "playing" : idleState;

    if (mediaSession.playbackState !== playbackState) {
      mediaSession.playbackState = playbackState;
    }
  }, []);

  const syncMediaPositionState = useCallback(() => {
    const audio = activeAudio.current;
    const { playbackRate, readyState } = audio;
    const { position: currentTime, duration } = trackTiming(audio, continuous.current);
    if (
      readyState < audio.HAVE_METADATA ||
      !Number.isFinite(duration) || duration <= 0 ||
      !Number.isFinite(currentTime) ||
      !Number.isFinite(playbackRate) || playbackRate === 0
    ) {
      setMediaPositionState();
      return;
    }

    const position = Math.min(duration, Math.max(0, currentTime));
    if (!setMediaPositionState({ duration, playbackRate, position })) return;
    lastMediaPositionAt.current = performance.now();
    if (debugEventsRef.current === null) return;

    const track = getDiagnosticTrackId(loadedVideoId.current ?? "");
    const seconds = formatDiagnosticSeconds(duration);
    const signature = `${streamRequest.current}/${track}/${seconds}`;
    if (durationDiagnostics.current.mediaSession !== signature) {
      durationDiagnostics.current.mediaSession = signature;
      recordPlaybackEvent(`Duración enviada a Media Session · pista=${track} · duración=${seconds} · posición=${formatDiagnosticSeconds(position)}`);
    }
  }, [recordPlaybackEvent]);

  const prepareArtwork = useCallback((thumbnail?: string) => {
    const original = artworkSource(thumbnail ?? "");
    if (!original) return;
    const cache = remoteArtwork.current;
    const existing = cache.get(original.src);
    if (existing) return existing;

    const large = original.src.replace("w60-h60", "w300-h300");
    const ready = (async () => {
      const preferred = artworkSource(await fetchAndCacheImage(large));
      const image = preferred?.type ? preferred : large !== original.src
        ? artworkSource(await fetchAndCacheImage(original.src)) : undefined;
      return image?.type ? image : undefined;
    })().catch(() => undefined);
    const entry: CachedArtwork = { ready };
    void ready.then((image) => {
      if (image) entry.image = image;
      else if (cache.get(original.src) === entry) cache.delete(original.src);
    });

    if (cache.size >= 8) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    cache.set(original.src, entry);
    return entry;
  }, []);

  // null means local media without a thumbnail. undefined uses the stream artwork.
  const publishMediaMetadata = useCallback((source: AudioSource | null, localThumbnail?: Blob | null) => {
    if (!navigator.mediaSession || typeof MediaMetadata !== "function") return;
    refreshRemoteArtwork.current = null;

    const metadata = source ? new MediaMetadata({
      title: source.audioTitle,
      artist: source.audioArtist,
      album: source.audioAlbum,
    }) : null;

    if (metadata) {
      const fallback = {
        ...LOCAL_ARTWORK_FALLBACK,
        src: new URL(LOCAL_ARTWORK_FALLBACK.src, document.baseURI).href,
      };
      try {
        if (localThumbnail !== undefined) {
          metadata.artwork = [fallback];
          if (localThumbnail?.size) {
            const request = streamRequest.current;
            void prepareLocalArtwork(localThumbnail).then((artwork) => {
              if (streamRequest.current === request && navigator.mediaSession.metadata === metadata) {
                metadata.artwork = artwork;
              }
            }).catch(() => {
              // La sesión ya tiene la imagen de reserva si no se puede decodificar la portada.
            });
          }
        } else {
          const cached = prepareArtwork(source?.audioThumbnail);
          const original = artworkSource(source?.audioThumbnail?.replace("w60-h60", "w300-h300") ?? "");
          const fallbackCache = prepareArtwork(fallback.src);
          const fallbackImage = fallbackCache?.image ?? fallback;
          const currentArtwork = cached?.image ?? original;
          metadata.artwork = currentArtwork && currentArtwork.src !== fallbackImage.src
            ? [currentArtwork, fallbackImage] : [fallbackImage];

          const applyCover = (entry?: CachedArtwork) => {
            void entry?.ready.then((image) => {
              if (!image || navigator.mediaSession.metadata !== metadata || image.src === metadata.artwork[0]?.src) return;
              const backup = fallbackCache?.image ?? fallback;
              metadata.artwork = image.src === backup.src ? [image] : [image, backup];
            });
          };
          applyCover(cached);
          refreshRemoteArtwork.current = () => applyCover(prepareArtwork(source?.audioThumbnail));
          void fallbackCache?.ready.then((cachedFallback) => {
            if (!cached?.image && cachedFallback && navigator.mediaSession.metadata === metadata &&
                !metadata.artwork[0]?.src.startsWith("data:")) {
              metadata.artwork = original && original.src !== fallback.src
                ? [original, cachedFallback] : [cachedFallback];
            }
          });
        }
      } catch (error) {
        metadata.artwork = [fallback];
        console.warn("Failed to set MediaSession artwork:", error);
      }
    }

    navigator.mediaSession.metadata = metadata;
  }, [prepareArtwork]);

  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) refreshRemoteArtwork.current?.();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  const failTrackTransition = useCallback(
    (transition: TrackTransition, failure?: TrackFailure) => {
      const retryManually = transition.autoAdvance !== null &&
        (transition.autoAdvance === "background" || document.hidden);
      const canRetry = retryManually || transition.resumeAt !== null || failure === "unsupported";
      const keepSource = canRetry && failure === "blocked";

      if (failure === "unsupported" && transition.source && debugEventsRef.current !== null) {
        rejectedSource.current = {
          videoId: transition.song.videoId,
          url: transition.source.audioSrc,
        };
      }

      transition.shouldPlay = false;
      transition.playAttempt = null;
      if (retryManually) transition.autoAdvance = "background";
      trackTransition.current = canRetry ? transition : null;
      const audio = activeAudio.current;
      audio.pause();
      if (!keepSource) {
        if (canRetry) streamCache.current.delete(transition.song.videoId);
        transition.source = null;
        transition.retryOnPlay = canRetry;
        loadedVideoId.current = null;
        releaseAudioSource(audio);
        if (!canRetry) publishMediaMetadata(null);
        setCurrentTime(transition.resumeAt ?? 0);
        setDuration(0);
      }

      setIsPlaying(false);
      savePlaybackSnapshot();
      syncMediaPlaybackState();
      syncMediaPositionState();
    },
    [publishMediaMetadata, savePlaybackSnapshot, syncMediaPlaybackState, syncMediaPositionState],
  );

  const handleRemoteFailure = useCallback((audio: HTMLAudioElement) => {
    const transition = trackTransition.current;
    const song = transition?.song ?? snapshotRef.current?.track;
    const url = audio.getAttribute("src");
    if (!song || !url || loadedVideoId.current !== song.videoId) return false;
    if (!/^https?:/i.test(audio.src)) return false;
    const playbackUrl = new URL(audio.src);
    if (!/\/v1\/song\/stream\/[A-Za-z0-9_-]{11}\/?$/.test(playbackUrl.pathname)) return false;
    if (recovery.current) return true;

    const controller = new AbortController();
    recovery.current = controller;
    const request = streamRequest.current;
    const position = transition?.resumeAt ?? audio.currentTime;
    void getSongPlaybackFailure(playbackUrl, controller.signal).then((failure) => {
      if (controller.signal.aborted || request !== streamRequest.current || audio !== activeAudio.current) return;
      recovery.current = null;
      const track = getDiagnosticTrackId(song.videoId);
      recordPlaybackEvent(`Diagnóstico de audio · pista=${track} · ${failure.detail} · ${failure.kind}`);
      if (failure.kind === "transient" && !retriedTrack.current && !pauseRequested.current) {
        recordPlaybackEvent(`Reintento de audio · pista=${track} · posición=${formatDiagnosticSeconds(position)}`);
        retryTrack.current(song, position);
        return;
      }

      const pending = transition ?? {
        song, autoAdvance: null, resumeAt: position, source: null,
        shouldPlay: false, playAttempt: null, retryOnPlay: true,
      };
      pending.resumeAt = position;
      failTrackTransition(pending, "unsupported");
      streamCache.current.set(song.videoId, url);
      recordPlaybackEvent(`Audio pendiente de reintento manual · pista=${track}`);
      setPlaybackIssue({ videoId: song.videoId, ageRestricted: failure.kind === "age_restricted" });
    }).finally(() => {
      if (recovery.current === controller) recovery.current = null;
    });
    return true;
  }, [failTrackTransition, recordPlaybackEvent]);

  const playPendingTrack = useCallback(
    (transition: TrackTransition) => {
      if (!transition.source || transition.playAttempt) return;

      const audio = activeAudio.current;
      const request = streamRequest.current;
      activatePlaybackAudioSession();
      recordPlaybackEvent("play() solicitado");
      const attempt = audio.play();
      transition.playAttempt = attempt;

      const isCurrentAttempt = () =>
        request === streamRequest.current &&
        trackTransition.current === transition &&
        transition.playAttempt === attempt;

      void attempt.then(
        () => {
          if (!isCurrentAttempt()) return;
          recordPlaybackEvent("play() confirmado");
          if (rejectedSource.current?.videoId === transition.song.videoId) {
            rejectedSource.current = null;
          }
          trackTransition.current = null;
          syncMediaPlaybackState();
          syncMediaPositionState();
        },
        (error) => {
          if (!isCurrentAttempt()) return;
          const name = error instanceof DOMException ? error.name : "Error";
          recordPlaybackEvent(`play() rechazado · ${name}`);
          const session = continuous.current;
          if (session) {
            if (name === "NotAllowedError") {
              transition.shouldPlay = false;
              transition.playAttempt = null;
              setIsPlaying(false);
              syncMediaPlaybackState();
              savePlaybackSnapshot();
            } else {
              recoverContinuous.current(session);
            }
            return;
          }
          if ((audio.error || name === "NotSupportedError") && handleRemoteFailure(audio)) return;
          console.error("Failed to play audio:", error);
          const failure = name === "NotAllowedError"
            ? "blocked"
            : name === "NotSupportedError" ? "unsupported" : undefined;
          failTrackTransition(transition, failure);
        },
      );
    },
    [
      activatePlaybackAudioSession,
      failTrackTransition,
      handleRemoteFailure,
      recordPlaybackEvent,
      savePlaybackSnapshot,
      syncMediaPlaybackState,
      syncMediaPositionState,
    ],
  );

  const seekToTime = useCallback(
    (seconds: number) => {
      const audio = activeAudio.current;
      if (trackTransition.current && !trackTransition.current.source) return;
      if (!Number.isFinite(seconds)) return;
      if (audio.readyState < audio.HAVE_METADATA) return;
      const { start, duration } = trackTiming(audio, continuous.current);
      if (!Number.isFinite(duration) || duration <= 0) return;

      const position = Math.min(duration, Math.max(0, seconds));
      const session = continuous.current;
      if (session && !session.isBuffered(start + position)) {
        recoverContinuous.current(session, position);
        return;
      }
      audio.currentTime = start + position;
      setCurrentTime(position);
      syncMediaPositionState();
      if (audio.paused) savePlaybackSnapshot();
    },
    [savePlaybackSnapshot, syncMediaPositionState],
  );

  /** Mueve el audio a un porcentaje del total (0 a 100). */
  const handleProgress = useCallback(
    (value: number) => {
      if (!Number.isFinite(value)) return;
      const percent = Math.min(100, Math.max(0, value));
      seekToTime((percent / 100) * trackTiming(activeAudio.current, continuous.current).duration);
    },
    [seekToTime],
  );

  const handleMediaSeekTo = useCallback<MediaSessionActionHandler>(
    ({ seekTime }) => {
      if (seekTime === undefined) return;
      seekToTime(seekTime);
    },
    [seekToTime],
  );

  /**
   * Resuelve la URL del stream de una canción con caché (videoId → url).
   * Si no está cacheada, solicita y guarda la URL compartiendo la petición.
   */
  const requestStreamUrl = useCallback(({ videoId }: Song): Promise<string> => {
    const cachedUrl = streamCache.current.get(videoId);
    if (cachedUrl) return Promise.resolve(cachedUrl);

    const inFlight = streamRequestsInFlight.current;
    const pending = inFlight.get(videoId);
    if (pending) return pending;

    const track = getDiagnosticTrackId(videoId);
    recordPlaybackEvent(`Petición de URL iniciada · pista=${track}`);
    const request = getSongStream({ videoid: videoId })
      .then(({ url }) => {
        if (inFlight.get(videoId) !== request) return "";
        if (typeof url === "string" && url.trim()) {
          streamCache.current.set(videoId, url);
          recordPlaybackEvent(`URL recibida del endpoint · pista=${track}`);
          return url;
        }

        recordPlaybackEvent(`Respuesta sin URL de audio · pista=${track}`);
        console.warn(`No stream URL available for video ${videoId}.`);
        return "";
      })
      .catch((error) => {
        if (inFlight.get(videoId) === request) {
          recordPlaybackEvent(`Petición de URL fallida · pista=${track} · ${playbackErrorLabel(error)}`);
          console.error("Error resolving stream URL:", error);
        }
        throw error;
      })
      .finally(() => {
        if (inFlight.get(videoId) === request) inFlight.delete(videoId);
      });

    inFlight.set(videoId, request);
    return request;
  }, [recordPlaybackEvent]);

  const resolveStreamUrl = useCallback((song: Song): Promise<string> =>
    requestStreamUrl(song).catch(() => ""), [requestStreamUrl]);

  const discardPreparedTrack = useCallback(() => {
    const prepared = preparedTrack.current;
    preparedTrack.current = null;
    if (prepared) releaseAudioSource(prepared.audio);
  }, []);

  useEffect(() => {
    if (!customPlaylistId) return;
    const subscription = liveQuery(() => customPlaylistService.get(customPlaylistId)).subscribe({
      next: (savedPlaylist) => {
        const snapshot = snapshotRef.current;
        const previous = playlistRef.current;
        if (!savedPlaylist || activeCustomPlaylist.current !== customPlaylistId ||
            snapshot?.customPlaylistId !== customPlaylistId || snapshot.playlist !== previous) return;

        const activeItem = previous[snapshot.index];
        if (!activeItem || activeItem.song.videoId !== snapshot.track.videoId) return;
        const reordered = reorderLocalQueue(previous, savedPlaylist.contentSong);
        if (reordered.every((item, index) => item === previous[index])) return;

        const index = reordered.indexOf(activeItem);
        const items = reordered.map((item, queueIndex) => ({ ...item, index: queueIndex }));
        discardPreparedTrack();
        snapshotRef.current = { ...snapshot, playlist: items, index };
        replacePlaylist(items);
        setCurrentTrackIndex(index);
        savePlaybackSnapshot();
      },
      error: (error: unknown) => console.warn("Could not observe the active playlist order:", error),
    });
    return () => subscription.unsubscribe();
  }, [customPlaylistId, discardPreparedTrack, replacePlaylist, savePlaybackSnapshot]);

  const discardContinuousAudio = useCallback(() => {
    const session = continuous.current;
    if (!session) return;
    continuous.current = null;
    const audio = activeAudio.current;
    if (audio.getAttribute("src") === session.url) releaseAudioSource(audio);
    session.dispose();
  }, []);

  const fillContinuousAudio = useCallback((session: ContinuousAudio) => {
    if (continuous.current !== session || session.filling || session.finished || !session.last) return;
    session.filling = true;

    void (async () => {
      const prefetch = (offset: number, song: Song) => {
        session.prefetch(offset, song, () => requestStreamUrl(song), (error) => {
          recordPlaybackEvent(`MediaSource · reintento de precarga · pista=${getDiagnosticTrackId(song.videoId)} · ${playbackErrorLabel(error)}`);
        });
      };
      try {
        const { current, queue, last } = session;
        if (current && queue && last) {
          for (let offset = last.offset + 1; offset <= current.offset + 2; offset++) {
            const next = queue.playlist[queue.index + offset];
            if (next) {
              prepareArtwork(next.song.thumbnail);
              prefetch(offset, next.song);
            }
          }
        }
        await session.evictPlayed(activeAudio.current.currentTime);
        while (continuous.current === session) {
          const { current, last, queue } = session;
          const time = activeAudio.current.currentTime;
          if (!await session.fillBuffer(time) || continuous.current !== session) return;
          if (!current || !last || !queue) return;
          const next = queue.playlist[queue.index + last.offset + 1];
          if (!next) {
            session.finish();
            return;
          }
          if (last.offset - current.offset >= 2) return;

          const offset = last.offset + 1;
          prefetch(offset, next.song);
          await session.appendPrefetched(offset, time);
          if (continuous.current === session) {
            recordPlaybackEvent(`MediaSource · pista en búfer · pista=${getDiagnosticTrackId(next.song.videoId)}`);
          }
        }
      } catch (error) {
        if (continuous.current !== session) return;
        const reason = playbackErrorLabel(error);
        recordPlaybackEvent(`MediaSource · error de precarga · ${reason}`);
        if (session.hasUnappendedAudio) {
          recoverContinuous.current(session);
          return;
        }
        session.failedNext = true;
        try {
          session.finish();
        } catch {
          recoverContinuous.current(session);
        }
      } finally {
        session.filling = false;
      }
    })();
  }, [prepareArtwork, recordPlaybackEvent, requestStreamUrl]);

  const syncContinuousTrack = useCallback((audio: HTMLAudioElement) => {
    const session = continuous.current;
    const range = session?.rangeAt(audio.currentTime);
    if (!session || !range || range === session.current || !session.queue) return;

    session.current = range;
    retriedTrack.current = false;
    const { song } = range;
    const index = session.queue.index + range.offset;
    const { position, duration } = trackTiming(audio, session);
    loadedVideoId.current = song.videoId;
    const snapshot = snapshotRef.current;
    if (snapshot) snapshotRef.current = { ...snapshot, track: song, index, position, duration, finished: false };
    setCurrentTrack(song);
    setCurrentTrackIndex(index);
    setDuration(duration);
    setCurrentTime(position);
    setIsFinish(false);
    publishMediaMetadata({
      audioSrc: session.url,
      audioTitle: song.title,
      audioArtist: getArtistNames(song),
      audioAlbum: song.album?.title,
      audioThumbnail: song.thumbnail,
    });
    recordPlaybackEvent(`MediaSource · avance continuo · pista=${getDiagnosticTrackId(song.videoId)} · índice=${index}`);
    if (debugEventsRef.current !== null) firstProgressAfterPlaying.current = audio.currentTime;
    syncMediaPlaybackState();
    syncMediaPositionState();
    savePlaybackSnapshot();
    fillContinuousAudio(session);
  }, [fillContinuousAudio, publishMediaMetadata, recordPlaybackEvent, savePlaybackSnapshot, syncMediaPlaybackState, syncMediaPositionState]);

  const prepareNextAudio = useCallback(() => {
    if (continuous.current) return;
    const audio = activeAudio.current;
    const snapshot = snapshotRef.current;
    if (playingAudio.current !== audio || audio.paused || audio.ended || audio.loop ||
        !snapshot || loadedVideoId.current !== snapshot.track.videoId) return;

    const { playlist, index: currentIndex } = snapshot;
    const index = currentIndex + 1;
    const item = playlist[index];
    if (!item) return;
    const { song } = item;
    const local = Boolean(snapshot.customPlaylistId && !item.queuedManually);
    if (!local) prepareArtwork(song.thumbnail);

    const previous = preparedTrack.current;
    let attempt: PreparedTrack["attempt"] = 1;
    if (previous?.playlist === playlist && previous.index === index && previous.videoId === song.videoId) {
      if (local || previous.status !== "failed" || previous.attempt === 2) return;
      attempt = 2;
      recordPlaybackEvent(`Reintento de precarga · pista=${getDiagnosticTrackId(song.videoId)}`);
    }
    discardPreparedTrack();

    const reserve = audio === audioElements[0] ? audioElements[1] : audioElements[0];
    const prepared: PreparedTrack = {
      playlist, index, videoId: song.videoId, audio: reserve, url: null, status: "pending", attempt,
    };
    preparedTrack.current = prepared;

    const load = (url: string) => {
      if (preparedTrack.current !== prepared) return;
      const track = getDiagnosticTrackId(song.videoId);
      if (!url) {
        prepared.status = "failed";
        recordPlaybackEvent(`Error de precarga · pista=${track} · sin URL`);
        return;
      }

      prepared.url = url;
      recordPlaybackEvent(`Precarga de audio iniciada · pista=${track}`);
      reserve.preload = "auto";
      assignAudioSource(reserve, url);
      reserve.load();
    };

    if (local) {
      void findLocalMedia(song.videoId).then((media) => {
        if (preparedTrack.current !== prepared) return;
        prepared.thumbnail = media?.thumbnail;
        load(media?.audio ? URL.createObjectURL(media.audio) : "");
      });
    } else {
      const url = streamCache.current.get(song.videoId);
      if (url) load(url);
      else void requestStreamUrl(song).then(load, (error: unknown) => {
        if (!isTransientPlaybackError(error)) prepared.attempt = 2;
        load("");
      });
    }
  }, [audioElements, discardPreparedTrack, prepareArtwork, recordPlaybackEvent, requestStreamUrl]);

  // Los eventos de reproducción solo modifican el estado del elemento activo.
  useEffect(() => {
    const bindAudioEvents = (audio: HTMLAudioElement) => {
      const handleTimeUpdate = () => {
        syncContinuousTrack(audio);
        if (performance.now() - lastMediaPositionAt.current >= 1000) {
          syncMediaPositionState();
        }
        if (trackTransition.current && !trackTransition.current.source) return;
        const session = continuous.current;
        const timing = trackTiming(audio, session);
        setCurrentTime(timing.position);
        if (session) {
          setDuration(timing.duration);
          fillContinuousAudio(session);
        }
        if (!audio.paused && Date.now() - lastSavedAt.current >= 5000) {
          savePlaybackSnapshot();
        }
        const prepared = preparedTrack.current;
        if (prepared?.status === "failed" && prepared.attempt === 1 &&
            (!activeCustomPlaylist.current || snapshotRef.current?.playlist[prepared.index]?.queuedManually)) {
          prepareNextAudio();
        }
        const initialPosition = firstProgressAfterPlaying.current;
        if (initialPosition !== null && !audio.paused && !audio.seeking && audio.currentTime > initialPosition) {
          firstProgressAfterPlaying.current = null;
          const track = getDiagnosticTrackId(loadedVideoId.current ?? "");
          const retry = retriedTrack.current ? " · reintento confirmado" : "";
          recordPlaybackEvent(`Primer avance · pista=${track} · ${formatDiagnosticSeconds(timing.position)}${retry}`);
        }
      };

      const handleLoadedMetadata = (event: Event) => {
        if (continuous.current) return;
        if (trackTransition.current && !trackTransition.current.source) return;
        recordAudioDuration(event.type === "loadedmetadata" ? "loadedmetadata" : "durationchange", audio);
        const resumeAt = trackTransition.current?.resumeAt;
        if (event.type === "loadedmetadata" && resumeAt != null && Number.isFinite(audio.duration)) {
          const position = Math.min(resumeAt, audio.duration);
          if (audio.currentTime !== position) audio.currentTime = position;
        }
        // Algunos streams reportan NaN hasta tener metadatos válidos.
        setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
        setCurrentTime(audio.currentTime);
        syncMediaPositionState();
      };

      const handleEnded = () => {
        syncContinuousTrack(audio);
        if (debugEventsRef.current !== null) {
          const track = getDiagnosticTrackId(loadedVideoId.current ?? "");
          recordPlaybackEvent(`ended · fin=${audio.ended} · pausa solicitada=${pauseRequested.current} · transición=${trackTransition.current !== null} · pista=${track} · posición final=${formatDiagnosticSeconds(audio.currentTime)} · duración=${formatDiagnosticSeconds(audio.duration)}`);
        }
        if (!audio.ended || audio.loop) return;
        if (trackTransition.current) {
          syncMediaPlaybackState();
          syncMediaPositionState();
          return;
        }
        setIsPlaying(false);
        setIsFinish(true);
        // Auto-next: al terminar (sin loop, que no dispara "ended") avanza a la
        // siguiente pista de la cola. Si no hay siguiente, queda en isFinish.
        const session = continuous.current;
        if (!pauseRequested.current && (!session || session.failedNext || session.finished)) {
          advanceTrackRef.current(document.hidden ? "background" : "foreground");
        }
        if (!trackTransition.current && snapshotRef.current) {
          snapshotRef.current.finished = true;
          savePlaybackSnapshot();
        }
        syncMediaPlaybackState();
        syncMediaPositionState();
      };

      // El estado de reproducción se sincroniza con los eventos nativos:
      // así refleja también pausas externas (MediaSession, fin de pista, etc.).
      const handlePlay = () => {
        if (audio.paused) return;
        setIsPlaying(true);
        setIsFinish(false);
        syncMediaPlaybackState();
        syncMediaPositionState();
      };
      const handlePlaying = () => {
        if (audio.paused || audio.ended) return;
        playingAudio.current = audio;
        if (playStartedAt.current !== null) {
          recordPlaybackEvent(`Inicio de audio · ${Math.round(performance.now() - playStartedAt.current)} ms`);
          playStartedAt.current = null;
        }
        if (debugEventsRef.current !== null) {
          firstProgressAfterPlaying.current = audio.currentTime;
          recordPlaybackEvent(`playing · ${audio.currentTime.toFixed(2)} s`);
        }
        prepareNextAudio();
      };
      const handlePause = () => {
        // Al terminar una pista, el navegador emite pause antes de ended.
        // ended decide si la sesión debe avanzar o quedar en pausa.
        if (!audio.paused || audio.ended) return;
        syncContinuousTrack(audio);
        recordPlaybackEvent(`pause · posición=${formatDiagnosticSeconds(audio.currentTime)}`);
        setIsPlaying(trackTransition.current?.shouldPlay ?? false);
        savePlaybackSnapshot();
        syncMediaPlaybackState();
        syncMediaPositionState();
      };
      const handleBuffering = ({ type }: Event) => {
        if (debugEventsRef.current === null) return;
        recordPlaybackEvent(`${type} · posición=${formatDiagnosticSeconds(audio.currentTime)} · readyState=${audio.readyState}`);
      };
      const handleSeeked = () => {
        syncContinuousTrack(audio);
        if (!trackTransition.current || trackTransition.current.source) {
          setCurrentTime(trackTiming(audio, continuous.current).position);
          if (audio.paused) savePlaybackSnapshot();
        }
        syncMediaPositionState();
      };
      const handleError = () => {
        const transition = trackTransition.current;
        const error = audio.error;
        if (!error) return;
        recordPlaybackEvent(`error de audio · código=${error.code} · posición=${formatDiagnosticSeconds(audio.currentTime)}`);
        if (continuous.current) {
          recoverContinuous.current(continuous.current);
          return;
        }
        if (handleRemoteFailure(audio) || !transition?.source) return;
        console.error("Failed to load audio:", error);
        const failure = error.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED
          ? "unsupported"
          : undefined;
        failTrackTransition(transition, failure);
      };

      const handlers = {
        timeupdate: handleTimeUpdate,
        loadedmetadata: handleLoadedMetadata,
        durationchange: handleLoadedMetadata,
        ratechange: syncMediaPositionState,
        seeked: handleSeeked,
        ended: handleEnded,
        play: handlePlay,
        playing: handlePlaying,
        waiting: handleBuffering,
        stalled: handleBuffering,
        pause: handlePause,
        error: handleError,
      };
      const removeActiveListeners = Object.entries(handlers).map(([event, handler]) => {
        const listener = (nativeEvent: Event) => {
          if (activeAudio.current === audio) handler(nativeEvent);
        };
        audio.addEventListener(event, listener);
        return () => audio.removeEventListener(event, listener);
      });

      const handlePreloadEvent = (event: Event) => {
        const prepared = preparedTrack.current;
        if (activeAudio.current === audio || prepared?.audio !== audio ||
            !prepared.url || audio.getAttribute("src") !== prepared.url) return;

        const track = getDiagnosticTrackId(prepared.videoId);
        if (event.type === "error" && audio.error) {
          recordPlaybackEvent(`Error de precarga · pista=${track} · código=${audio.error.code}`);
          prepared.status = "failed";
          prepared.url = null;
          releaseAudioSource(audio);
        } else if (event.type === "canplay" && prepared.status === "pending" &&
            audio.readyState >= audio.HAVE_FUTURE_DATA) {
          prepared.status = "ready";
          recordPlaybackEvent(`Audio precargado listo · pista=${track}`);
        }
      };
      audio.addEventListener("canplay", handlePreloadEvent);
      audio.addEventListener("error", handlePreloadEvent);

      return () => {
        for (const remove of removeActiveListeners) remove();
        audio.removeEventListener("canplay", handlePreloadEvent);
        audio.removeEventListener("error", handlePreloadEvent);
      };
    };

    const removeListeners = audioElements.map(bindAudioEvents);
    return () => {
      for (const remove of removeListeners) remove();
    };
  }, [audioElements, failTrackTransition, fillContinuousAudio, handleRemoteFailure, prepareNextAudio, recordAudioDuration, recordPlaybackEvent, savePlaybackSnapshot, syncContinuousTrack, syncMediaPlaybackState, syncMediaPositionState]);

  /** Carga la cola y la posiciona en la canción seleccionada. */
  const loadPlaylist = useCallback((song: Song, playlistId?: string) => {
    const videoid = song.videoId;
    selectCustomPlaylist();
    setAlbumBrowseId(null);
    setCurrentTrack(song);

    const currentRequest = playlistRequestRef.current;
    if (
      currentRequest?.videoid === videoid &&
      currentRequest.playlistId === playlistId
    ) {
      setCurrentTrackIndex(remoteQueue.current?.index ?? 0);
      return;
    }

    const request: NonNullable<typeof playlistRequestRef.current> = { videoid, playlistId, queuedSongs: [] };
    discardPreparedTrack();
    playlistRequestRef.current = request;
    remoteQueue.current = undefined;
    setCurrentTrackIndex(0);
    replacePlaylist([]);

    const setLoadedQueue = (remoteItems: PlaylistItem[]) => {
      const seedIndex = remoteItems.findIndex((item) => item.song.videoId === videoid);
      const base = seedIndex < 0 ? [createQueueItem(song, 0), ...remoteItems] : remoteItems;
      const appended = request.queuedSongs?.map((track, offset) => createQueueItem(track, base.length + offset, true)) ?? [];
      request.queuedSongs = undefined;
      const items = [...base, ...appended];
      const index = Math.max(0, seedIndex);
      const queue = { playlist: items, index };
      remoteQueue.current = queue;
      const session = continuous.current;
      if (session) {
        session.queue = queue;
        fillContinuousAudio(session);
      }
      setCurrentTrackIndex(index);
      replacePlaylist(items);
    };

    void getSongPlaylist(request)
      .then(({ playlist: items }) => {
        if (playlistRequestRef.current !== request) return;

        setLoadedQueue(items);
      })
      .catch((error) => {
        if (playlistRequestRef.current !== request) return;

        playlistRequestRef.current = null;
        setLoadedQueue([]);
        console.error("Error loading song playlist:", error);
      });
  }, [discardPreparedTrack, fillContinuousAudio, replacePlaylist, selectCustomPlaylist]);

  const addToQueue = useCallback((song: Song) => {
    const snapshot = snapshotRef.current;
    const previous = playlistRef.current;
    const base = previous.length || !snapshot ? previous : [createQueueItem(snapshot.track, 0)];
    const items = [...base, createQueueItem(song, base.length, true)];
    const pendingSongs = playlistRequestRef.current?.queuedSongs;
    pendingSongs?.push(song);
    replacePlaylist(items);

    if (!snapshot) {
      setCurrentTrack(song);
      setCurrentTrackIndex(0);
      awaitingRestore.current = true;
      snapshotRef.current = {
        track: song, playlist: items, index: 0, albumBrowseId: null,
        position: 0, duration: 0, finished: false, looping: activeAudio.current.loop,
      };
    } else {
      snapshotRef.current = { ...snapshot, playlist: items };
    }
    savePlaybackSnapshot();

    // Mientras llega la radio, la cola provisional puede verse y seleccionarse.
    // El audio continuo recibe el orden definitivo al resolver la petición.
    if (pendingSongs) return;

    if (preparedTrack.current?.playlist === previous) preparedTrack.current.playlist = items;
    if (remoteQueue.current) remoteQueue.current = { ...remoteQueue.current, playlist: items };
    const session = continuous.current;
    if (session?.queue) {
      session.queue = { ...session.queue, playlist: items };
      fillContinuousAudio(session);
    }
  }, [fillContinuousAudio, replacePlaylist, savePlaybackSnapshot]);

  const loadAudioSource = useCallback(
    (audioSrc: string) => {
      const audio = activeAudio.current;
      playingAudio.current = null;
      audioSourceVersion.current++;
      loadedVideoId.current = null;
      assignAudioSource(audio, audioSrc);

      // Reinicia el progreso para la nueva pista.
      setCurrentTime(0);
      setDuration(0);
      setIsFinish(false);
    },
    [],
  );

  /** Carga la fuente y publica inmediatamente sus metadatos. */
  const setAudioSource = useCallback(
    (source: AudioSource) => {
      if (!source.audioSrc) {
        console.warn("setAudioSource: empty stream URL, source not changed.");
        return;
      }

      streamRequest.current++;
      recovery.current?.abort();
      recovery.current = null;
      setPlaybackIssue(null);
      discardPreparedTrack();
      discardContinuousAudio();
      trackTransition.current = null;
      awaitingRestore.current = false;
      setMediaPositionState();
      loadAudioSource(source.audioSrc);
      setIsPlaying(false);
      publishMediaMetadata(source);
      syncMediaPlaybackState();
    },
    [discardContinuousAudio, discardPreparedTrack, loadAudioSource, publishMediaMetadata, syncMediaPlaybackState],
  );

  /** Activa/desactiva la reproducción en bucle (propiedad nativa del Audio). */
  const toggleLoop = useCallback(() => {
    const audio = activeAudio.current;
    audio.loop = !audio.loop;
    if (audio.loop) discardPreparedTrack();
    setIsLooping(audio.loop);
    if (audio.loop && continuous.current) recoverContinuous.current(continuous.current);
  }, [discardPreparedTrack]);

  /**
   * Carga el stream de la selección más reciente y empieza a reproducirlo.
   */
  const startTrack = useCallback(
    (song: Song, autoAdvance: AutoAdvance | null = null, resumeAt: number | null = null,
      queueTarget?: ContinuousQueue, options: StartTrackOptions = {}) => {
      const request = ++streamRequest.current;
      recovery.current?.abort();
      recovery.current = null;
      const { shouldPlay = true, isRetry = false, direct = false } = options;
      retriedTrack.current = isRetry;
      setPlaybackIssue(null);
      if (!isRetry && shouldPlay) playStartedAt.current = performance.now();
      const snapshot = snapshotRef.current;
      const item = queueTarget ? queueTarget.playlist[queueTarget.index] : snapshot?.playlist[snapshot.index];
      const local = Boolean(activeCustomPlaylist.current && !(item?.song.videoId === song.videoId && item.queuedManually));
      const audio = activeAudio.current;
      discardContinuousAudio();
      const useContinuous = continuousEnabled && !activeCustomPlaylist.current && !audio.loop && !direct && !isRetry;
      const prepared = preparedTrack.current;
      const preparedUrl = prepared?.url;
      const preparedHasBuffer = prepared && prepared.audio.readyState >= prepared.audio.HAVE_FUTURE_DATA;
      // En segundo plano, usa la fuente asignada aunque siga cargando.
      const usePreparedAudio = !useContinuous && resumeAt === null && prepared && preparedUrl &&
        prepared.playlist === queueTarget?.playlist && prepared.index === queueTarget.index &&
        prepared.videoId === song.videoId && prepared.audio.getAttribute("src") === preparedUrl &&
        !prepared.audio.error &&
        (autoAdvance === "background" || preparedHasBuffer);
      if (usePreparedAudio) {
        preparedTrack.current = null;
      } else {
        discardPreparedTrack();
      }
      const transition: TrackTransition = {
        song,
        autoAdvance,
        resumeAt,
        source: null,
        shouldPlay,
        playAttempt: null,
        retryOnPlay: false,
      };
      trackTransition.current = transition;
      awaitingRestore.current = false;
      pauseRequested.current = !shouldPlay;
      syncMediaPlaybackState();
      setIsPlaying(shouldPlay);
      setIsFinish(false);
      setCurrentTime(resumeAt ?? 0);
      setDuration(0);

      const loadTrack = (url: string, preloadedAudio?: HTMLAudioElement, thumbnail?: Blob) => {
        if (request !== streamRequest.current || trackTransition.current !== transition) return;
        if (!url) {
          recordPlaybackEvent(`No se obtuvo una URL de audio · pista=${getDiagnosticTrackId(song.videoId)}`);
          failTrackTransition(transition, local ? undefined : "unsupported");
          if (!local) setPlaybackIssue({ videoId: song.videoId, ageRestricted: false });
          return;
        }

        const source = {
          audioSrc: url,
          audioTitle: song.title,
          audioArtist: getArtistNames(song),
          audioAlbum: song.album?.title,
          audioThumbnail: local ? undefined : song.thumbnail,
        };

        const completeLoad = (position = resumeAt) => {
          loadedVideoId.current = song.videoId;
          transition.source = source;
          if (position !== null) {
            activeAudio.current.currentTime = position;
            setCurrentTime(position);
          }
          if (transition.shouldPlay) playPendingTrack(transition);
          publishMediaMetadata(source, local ? thumbnail ?? null : undefined);
          syncMediaPlaybackState();
          syncMediaPositionState();
        };

        if (useContinuous && /^https?:/i.test(url)) {
          const session = new ContinuousAudio();
          const latestPlaylist = playlistRef.current;
          const latestItem = queueTarget && latestPlaylist[queueTarget.index];
          session.queue = queueTarget && latestItem?.song.videoId === song.videoId && (!item || latestItem === item)
            ? { playlist: latestPlaylist, index: queueTarget.index }
            : queueTarget ?? remoteQueue.current;
          continuous.current = session;
          loadAudioSource(session.url);
          recordPlaybackEvent(`MediaSource · apertura · pista=${getDiagnosticTrackId(song.videoId)}`);
          void session.append(song, url).then((range) => {
            if (continuous.current !== session || trackTransition.current !== transition) return;
            if (resumeAt !== null && !session.isBuffered(resumeAt)) {
              throw new Error("Restored time is outside the preview buffer");
            }
            setDuration(range.end - range.start);
            completeLoad(resumeAt === null ? null : Math.min(resumeAt, range.end));
            fillContinuousAudio(session);
          }).catch((error: unknown) => {
            if (continuous.current !== session || trackTransition.current !== transition) return;
            const reason = playbackErrorLabel(error);
            const transient = isTransientPlaybackError(error);
            if (transient && retriedTrack.current) {
              discardContinuousAudio();
              recordPlaybackEvent(`MediaSource · reintento agotado · ${reason}`);
              failTrackTransition(transition, "unsupported");
              setPlaybackIssue({ videoId: song.videoId, ageRestricted: false });
              return;
            }
            if (transient) retriedTrack.current = true;
            recordPlaybackEvent(`MediaSource · reproducción directa · ${reason}`);
            discardContinuousAudio();
            loadAudioSource(url);
            completeLoad();
          });
          return;
        }

        firstProgressAfterPlaying.current = null;
        const failed = rejectedSource.current;
        if (failed?.videoId === song.videoId) {
          const comparison = url === failed.url ? "la misma" : "distinta";
          recordPlaybackEvent(`URL del reintento · ${comparison} · pista=${getDiagnosticTrackId(song.videoId)}`);
        }
        const track = getDiagnosticTrackId(song.videoId);
        setMediaPositionState();
        if (preloadedAudio) {
          recordPlaybackEvent(`Cambio con audio precargado · pista=${track} · readyState=${preloadedAudio.readyState}`);
          preloadedAudio.loop = audio.loop;
          playingAudio.current = null;
          audioSourceVersion.current++;
          activeAudio.current = preloadedAudio;
          setDuration(Number.isFinite(preloadedAudio.duration) ? preloadedAudio.duration : 0);
        } else {
          recordPlaybackEvent(`Carga de la fuente · pista=${track}`);
          loadAudioSource(url);
        }
        completeLoad();
        if (preloadedAudio) recordAudioDuration("activación precargada", preloadedAudio);
        if (preloadedAudio) releaseAudioSource(audio);
      };

      // Con el audio o la URL preparados, play() ocurre dentro de ended.
      const cachedUrl = local ? undefined : streamCache.current.get(song.videoId);
      const requestPending = !local && streamRequestsInFlight.current.has(song.videoId);
      const urlState = cachedUrl || usePreparedAudio ? "lista" : requestPending ? "pendiente" : "sin solicitar";
      recordPlaybackEvent(`Cambio de pista · ${autoAdvance ?? "manual"} · URL ${urlState}`);
      if (usePreparedAudio) {
        if (!local && autoAdvance === "background" && !preparedHasBuffer) {
          recordPlaybackEvent(`Cambio en el mismo elemento · pista=${getDiagnosticTrackId(song.videoId)} · precarga readyState=${prepared.audio.readyState}`);
          loadTrack(preparedUrl);
          releaseAudioSource(prepared.audio);
        } else {
          loadTrack(preparedUrl, prepared.audio, prepared.thumbnail);
        }
      } else {
        if (autoAdvance && queueTarget) {
          recordPlaybackEvent(`Cambio sin audio precargado · pista=${getDiagnosticTrackId(song.videoId)}`);
        }
        if (local) {
          void findLocalMedia(song.videoId).then((media) => {
            if (request === streamRequest.current && trackTransition.current === transition) {
              loadTrack(media?.audio ? URL.createObjectURL(media.audio) : "", undefined, media?.thumbnail);
            }
          });
        } else if (cachedUrl) {
          loadTrack(cachedUrl);
        } else {
          void requestStreamUrl(song).catch((error: unknown) => {
            if (request !== streamRequest.current || trackTransition.current !== transition ||
                !transition.shouldPlay || retriedTrack.current || !isTransientPlaybackError(error)) throw error;
            retriedTrack.current = true;
            recordPlaybackEvent(`Reintento de URL · pista=${getDiagnosticTrackId(song.videoId)} · ${playbackErrorLabel(error)}`);
            return requestStreamUrl(song);
          }).then(loadTrack, () => loadTrack(""));
        }
      }
    },
    [
      continuousEnabled,
      discardContinuousAudio,
      discardPreparedTrack,
      failTrackTransition,
      fillContinuousAudio,
      loadAudioSource,
      playPendingTrack,
      publishMediaMetadata,
      recordAudioDuration,
      recordPlaybackEvent,
      requestStreamUrl,
      syncMediaPlaybackState,
      syncMediaPositionState,
    ],
  );

  useLayoutEffect(() => {
    retryTrack.current = (song, position) => startTrack(song, null, position, undefined, { isRetry: true });
    recoverContinuous.current = (session, seekPosition, playOverride) => {
      if (continuous.current !== session) return;
      const audio = activeAudio.current;
      syncContinuousTrack(audio);
      const transition = trackTransition.current;
      const { current, queue } = session;
      const song = current?.song ?? transition?.song;
      if (!song) return;

      const position = seekPosition ?? (current ? trackTiming(audio, session).position : transition?.resumeAt ?? null);
      const target = queue && { playlist: queue.playlist, index: queue.index + (current?.offset ?? 0) };
      const shouldPlay = playOverride ?? transition?.shouldPlay ??
        (!pauseRequested.current && (!audio.paused || (audio.error !== null && playingAudio.current === audio)));
      const networkError = audio.error?.code === MediaError.MEDIA_ERR_NETWORK;
      if (networkError && retriedTrack.current) {
        discardContinuousAudio();
        const pending = transition ?? {
          song, autoAdvance: null, resumeAt: position, source: null,
          shouldPlay: false, playAttempt: null, retryOnPlay: true,
        };
        pending.resumeAt = position;
        failTrackTransition(pending, "unsupported");
        setPlaybackIssue({ videoId: song.videoId, ageRestricted: false });
        recordPlaybackEvent(`MediaSource · reintento agotado · pista=${getDiagnosticTrackId(song.videoId)}`);
        return;
      }
      recordPlaybackEvent(`MediaSource · recuperación directa · pista=${getDiagnosticTrackId(song.videoId)}`);
      startTrack(song, null, position, target, { direct: true, shouldPlay, isRetry: networkError || retriedTrack.current });
    };
  }, [discardContinuousAudio, failTrackTransition, recordPlaybackEvent, startTrack, syncContinuousTrack]);

  /** Reproduce la pista pendiente o reanuda la fuente actual. */
  const playPlayback = useCallback(() => {
    pauseRequested.current = false;
    const transition = trackTransition.current;
    if (transition?.retryOnPlay) {
      startTrack(transition.song, transition.autoAdvance, transition.resumeAt, undefined, { direct: true });
      return;
    }
    if (transition) {
      if (!transition.shouldPlay) playStartedAt.current = performance.now();
      transition.shouldPlay = true;
      setIsPlaying(true);
      syncMediaPlaybackState();
      playPendingTrack(transition);
      return;
    }

    const snapshot = snapshotRef.current;
    if (awaitingRestore.current && snapshot) {
      startTrack(snapshot.track, null, snapshot.finished ? 0 : snapshot.position,
        { playlist: snapshot.playlist, index: snapshot.index });
      return;
    }

    const audio = activeAudio.current;
    if (!audio.paused && !audio.ended) return;
    if (audio.ended) {
      const session = continuous.current;
      const start = session?.current?.start ?? 0;
      if (session && !session.isBuffered(start)) {
        recoverContinuous.current(session, 0, true);
        return;
      }
      audio.currentTime = start;
    }
    playStartedAt.current = performance.now();
    activatePlaybackAudioSession();
    audio.play().catch((error) => {
      if (audio.error && continuous.current) {
        recoverContinuous.current(continuous.current);
        return;
      }
      if (audio.error && handleRemoteFailure(audio)) return;
      console.error("Failed to play audio:", error);
    });
  }, [
    activatePlaybackAudioSession,
    handleRemoteFailure,
    playPendingTrack,
    startTrack,
    syncMediaPlaybackState,
  ]);

  const pausePlayback = useCallback(() => {
    pauseRequested.current = true;
    const transition = trackTransition.current;
    if (transition) {
      transition.shouldPlay = false;
      transition.playAttempt = null;
      setIsPlaying(false);
    }
    if (recovery.current) setIsPlaying(false);
    activeAudio.current.pause();
    syncMediaPlaybackState();
    syncMediaPositionState();
    savePlaybackSnapshot();
  }, [savePlaybackSnapshot, syncMediaPlaybackState, syncMediaPositionState]);

  const togglePlayPause = useCallback(() => {
    const audio = activeAudio.current;
    if (trackTransition.current?.shouldPlay ?? (!pauseRequested.current &&
      (recovery.current !== null || (!audio.paused && !audio.ended)))) {
      pausePlayback();
    } else {
      playPlayback();
    }
  }, [pausePlayback, playPlayback]);

  const playPlaylistTrack = useCallback(
    (index: number, autoAdvance: AutoAdvance | null = null) => {
      const playlist = playlistRef.current;
      const item = playlist[index];
      if (!item) return;

      if (playlistRequestRef.current?.queuedSongs) playlistRequestRef.current = null;

      const session = continuous.current;
      const range = session?.queue?.playlist === playlist ? session.rangeFor(index) : undefined;
      if (!autoAdvance && range && session?.isBuffered(range.start)) {
        const audio = activeAudio.current;
        audio.currentTime = range.start;
        syncContinuousTrack(audio);
        setCurrentTime(trackTiming(audio, session).position);
        syncMediaPositionState();
        savePlaybackSnapshot();
        playPlayback();
        return;
      }

      setCurrentTrackIndex(index);
      setCurrentTrack(item.song);
      startTrack(item.song, autoAdvance, null, { playlist, index }, {
        direct: Boolean(autoAdvance && (session?.failedNext || session?.finished)),
      });

      // Conserva la selección aunque el navegador suspenda la página antes del render.
      snapshotRef.current = {
        track: item.song,
        playlist,
        index,
        albumBrowseId,
        customPlaylistId,
        position: 0,
        duration: 0,
        finished: false,
        looping: activeAudio.current.loop,
      };
      savePlaybackSnapshot();
    },
    [albumBrowseId, customPlaylistId, playPlayback, savePlaybackSnapshot, startTrack, syncContinuousTrack, syncMediaPositionState],
  );

  /** Reproduce la pista siguiente de la cola (si existe). */
  const advanceTrack = useCallback(
    (autoAdvance: AutoAdvance | null) => {
      const snapshot = snapshotRef.current;
      if (!snapshot) return;

      const nextIndex = snapshot.index + 1;
      if (autoAdvance) {
        recordPlaybackEvent(`Avance automático · siguiente=${Boolean(playlistRef.current[nextIndex])}`);
      }
      playPlaylistTrack(nextIndex, autoAdvance);
    },
    [playPlaylistTrack, recordPlaybackEvent],
  );

  const nextTrack = useCallback(() => advanceTrack(null), [advanceTrack]);

  useEffect(() => {
    if (!isPlaying || !currentTrack || isLooping) return;

    prepareNextAudio();
  }, [currentTrack, currentTrackIndex, customPlaylistId, isLooping, isPlaying, playlist, prepareNextAudio]);

  /** Reproduce la pista anterior; si no hay, reinicia la actual. */
  const previousTrack = useCallback(() => {
    const snapshot = snapshotRef.current;
    if (!snapshot) return;

    const previousIndex = snapshot.index - 1;

    if (previousIndex < 0) {
      // Patrón estándar de apps de música: reiniciar la pista actual.
      seekToTime(0);
      return;
    }

    playPlaylistTrack(previousIndex);
  }, [playPlaylistTrack, seekToTime]);

  /**
   * Selecciona una canción y carga su cola. Conserva el progreso de la pista actual.
   */
  const playSong = useCallback(
    (song: Song, useArtistPlaylist = false, resume = false) => {
      setIsPlayerViewOpen(true);
      const wasLocal = Boolean(activeCustomPlaylist.current);

      const playlistId = useArtistPlaylist
        ? song.playlistId || undefined
        : undefined;
      const queueRequest = playlistRequestRef.current;
      const replacesContinuousQueue = continuous.current &&
        (queueRequest?.videoid !== song.videoId || queueRequest.playlistId !== playlistId);
      loadPlaylist(song, playlistId);
      const transition = trackTransition.current;
      if (wasLocal || replacesContinuousQueue || (transition && !transition.source) || loadedVideoId.current !== song.videoId) {
        startTrack(song);
      } else if (resume) {
        playPlayback();
      }
    },
    [loadPlaylist, playPlayback, startTrack],
  );

  const startRadio = useCallback((song: Song) => playSong(song, false, true), [playSong]);

  const playAlbum = useCallback(
    (browseId: string, songs: Song[], startIndex: number) => {
      const song = songs[startIndex];
      if (!song) return;

      playlistRequestRef.current = null;
      remoteQueue.current = undefined;
      selectCustomPlaylist();
      setAlbumBrowseId(browseId);
      const items = songs.map((track, index) => createQueueItem(track, index));
      replacePlaylist(items);
      setCurrentTrackIndex(startIndex);
      setCurrentTrack(song);
      setIsPlayerViewOpen(true);
      startTrack(song, null, null, { playlist: items, index: startIndex });
    },
    [replacePlaylist, selectCustomPlaylist, startTrack],
  );

  const playCustomPlaylist = useCallback((id: string, tracks: PlaylistItem[], startIndex: number) => {
    const item = tracks[startIndex];
    if (!item) return;

    playlistRequestRef.current = null;
    remoteQueue.current = undefined;
    selectCustomPlaylist(id);
    setAlbumBrowseId(null);
    replacePlaylist(tracks);
    setCurrentTrackIndex(startIndex);
    setCurrentTrack(item.song);
    setIsPlayerViewOpen(true);
    startTrack(item.song, null, null, { playlist: tracks, index: startIndex });
  }, [replacePlaylist, selectCustomPlaylist, startTrack]);

  const discardPlaybackRequests = useCallback(() => {
    discardPreparedTrack();
    discardContinuousAudio();
    remoteQueue.current = undefined;
    playingAudio.current = null;
    streamRequest.current++;
    recovery.current?.abort();
    recovery.current = null;
    trackTransition.current = null;
    playlistRequestRef.current = null;
    streamRequestsInFlight.current.clear();
    streamCache.current.clear();
    rejectedSource.current = null;
  }, [discardContinuousAudio, discardPreparedTrack]);

  useEffect(() => {
    return () => {
      discardPlaybackRequests();
      for (const audio of audioElements) releaseAudioSource(audio);
      releasePlaybackAudioSession();
      publishMediaMetadata(null);
    };
  }, [audioElements, discardPlaybackRequests, publishMediaMetadata, releasePlaybackAudioSession]);

  /**
   * Detiene la reproducción y limpia la pista, la cola y la caché de streams.
   * El FooterPlayer se oculta al quedar currentTrack en null.
   */
  const stopPlayback = useCallback(() => {
    discardPlaybackRequests();
    setPlaybackIssue(null);
    pauseRequested.current = true;
    awaitingRestore.current = false;
    snapshotRef.current = null;
    writeLocalPlaybackData(PLAYBACK_SESSION_KEY, null);
    for (const audio of audioElements) {
      audio.loop = false;
      releaseAudioSource(audio);
    }
    releasePlaybackAudioSession();

    // Reinicia todo el estado de reproducción.
    setIsPlaying(false);
    setIsFinish(false);
    setIsLooping(false);
    setCurrentTime(0);
    setDuration(0);
    setCurrentTrack(null);
    replacePlaylist([]);
    setAlbumBrowseId(null);
    selectCustomPlaylist();

    setCurrentTrackIndex(0);
    loadedVideoId.current = null;

    // Cierra la vista de reproducción (si estaba abierta).
    setIsPlayerViewOpen(false);

    // Limpia los controles del sistema.
    setMediaPositionState();
    publishMediaMetadata(null);
    if ("mediaSession" in navigator) {
      navigator.mediaSession.playbackState = "none";
    }
  }, [audioElements, discardPlaybackRequests, publishMediaMetadata, releasePlaybackAudioSession, replacePlaylist, selectCustomPlaylist]);

  const stopCustomPlaylist = useCallback((id: string) => {
    if (activeCustomPlaylist.current === id) stopPlayback();
  }, [stopPlayback]);

  /** Abre la vista de reproducción a pantalla completa. */
  const openPlayerView = useCallback(() => setIsPlayerViewOpen(true), []);

  /** Cierra la vista de reproducción (el audio sigue sonando). */
  const closePlayerView = useCallback(() => setIsPlayerViewOpen(false), []);

  // Mantiene las referencias "latest" sincronizadas con los callbacks.
  useLayoutEffect(() => {
    advanceTrackRef.current = advanceTrack;
    previousTrackRef.current = previousTrack;
  }, [advanceTrack, previousTrack]);

  // Controles del sistema (MediaSession): reproducción, cola y posición.
  useEffect(() => {
    const { mediaSession } = navigator;
    recordPlaybackEvent(`Media Session · setActionHandler=${typeof mediaSession?.setActionHandler === "function"} · setPositionState=${typeof mediaSession?.setPositionState === "function"}`);
    if (typeof mediaSession?.setActionHandler !== "function") return;

    const registeredActions = new Set<MediaSessionAction>();

    const registerAction = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null,
      timing: "inicio" | "playing" = "inicio",
    ) => {
      const trackAction = action === "nexttrack" || action === "previoustrack";
      const track = getDiagnosticTrackId(loadedVideoId.current ?? "");
      try {
        mediaSession.setActionHandler(action, handler);
        if (handler) registeredActions.add(action);
        if (trackAction) {
          recordPlaybackEvent(`Media Session · ${action} aceptado · registro=${timing} · pista=${track}`);
        }
      } catch (error) {
        if (trackAction) {
          const name = error instanceof DOMException ? error.name : "Error";
          recordPlaybackEvent(`Media Session · ${action} rechazado · registro=${timing} · pista=${track} · ${name}`);
        }
        if (!(error instanceof DOMException && error.name === "NotSupportedError")) {
          console.warn("MediaSession action registration failed:", action, error);
        }
      }
    };

    const recordTrackCommand = (action: "previoustrack" | "nexttrack") => {
      const track = getDiagnosticTrackId(loadedVideoId.current ?? "");
      recordPlaybackEvent(`Media Session · comando ${action} recibido · pista=${track}`);
    };

    const registerTrackActions = (timing: "inicio" | "playing") => {
      registerAction("previoustrack", () => {
        recordTrackCommand("previoustrack");
        previousTrackRef.current();
      }, timing);
      registerAction("nexttrack", () => {
        recordTrackCommand("nexttrack");
        advanceTrackRef.current(null);
      }, timing);
    };

    let registeredSourceVersion = -1;
    const bindTrackActions = (audio: HTMLAudioElement) => {
      const handlePlaying = () => {
        if (activeAudio.current !== audio || audio.paused || audio.ended ||
          registeredSourceVersion === audioSourceVersion.current) return;
        registeredSourceVersion = audioSourceVersion.current;
        registerTrackActions("playing");
      };
      audio.addEventListener("playing", handlePlaying);
      return () => audio.removeEventListener("playing", handlePlaying);
    };

    registerAction("play", playPlayback);
    registerAction("pause", pausePlayback);
    registerAction("seekto", handleMediaSeekTo);
    registerAction("seekforward", null);
    registerAction("seekbackward", null);
    registerTrackActions("inicio");
    const removeTrackListeners = audioElements.map(bindTrackActions);

    return () => {
      for (const remove of removeTrackListeners) remove();
      for (const action of registeredActions) {
        mediaSession.setActionHandler(action, null);
      }
    };
  }, [audioElements, handleMediaSeekTo, pausePlayback, playPlayback, recordPlaybackEvent]);

  // Valor memoizado del contexto (evita re-renders innecesarios).
  const value = useMemo<PlayerContextValue>(
    () => ({
      togglePlayPause,
      handleProgress,
      status: { isPlaying, isFinish, isLooping },
      setAudioSource,
      toggleLoop,
      currentTime,
      duration,
      playbackIssue,
      resolveStreamUrl,
      loadPlaylist,
      playPlaylistTrack,
      nextTrack,
      previousTrack,
      currentTrack,
      playlist,
      currentPlaylistIndex: currentTrackIndex,
      albumBrowseId,
      playAlbum,
      customPlaylistId,
      isCurrentTrackLocal: Boolean(customPlaylistId && !playlist[currentTrackIndex]?.queuedManually),
      playCustomPlaylist,
      stopCustomPlaylist,
      playSong,
      startRadio,
      addToQueue,
      stopPlayback,
      isPlayerViewOpen,
      openPlayerView,
      closePlayerView,
    }),
    [
      togglePlayPause,
      handleProgress,
      isPlaying,
      isFinish,
      isLooping,
      setAudioSource,
      toggleLoop,
      currentTime,
      duration,
      playbackIssue,
      resolveStreamUrl,
      loadPlaylist,
      playPlaylistTrack,
      nextTrack,
      previousTrack,
      currentTrack,
      playlist,
      currentTrackIndex,
      albumBrowseId,
      playAlbum,
      customPlaylistId,
      playCustomPlaylist,
      stopCustomPlaylist,
      playSong,
      startRadio,
      addToQueue,
      stopPlayback,
      isPlayerViewOpen,
      openPlayerView,
      closePlayerView,
    ],
  );

  return (
    <PlayerContext.Provider value={value}>
      <PlaybackDebugContext.Provider value={debugEvents}>
        {children}
      </PlaybackDebugContext.Provider>
    </PlayerContext.Provider>
  );
}
