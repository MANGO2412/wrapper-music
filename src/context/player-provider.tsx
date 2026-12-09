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

import {
  PlayerContext,
  type AudioSource,
  type PlayerContextValue,
} from "@/context/player-context";
// Servicios HTTP (stream y playlist) — el provider es su único consumidor.
import { getSongPlaylist } from "@/service/songPlaylist";
import { getSongPlaybackFailure, getSongStream } from "@/service/songStream";
import { customPlaylistService } from "@/service/customPlaylist";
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
};

function setMediaPositionState(state?: MediaPositionState) {
  const mediaSession = navigator.mediaSession;
  if (typeof mediaSession?.setPositionState !== "function") return false;
  mediaSession.setPositionState(state);
  return true;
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
  const localArtworkUrl = useRef<string | null>(null);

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
  const [debugEvents] = useState(readPlaybackDebug);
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
    const position = sourceMatches && Number.isFinite(audio.currentTime)
      ? audio.currentTime
      : snapshot.position;
    const duration = sourceMatches && Number.isFinite(audio.duration)
      ? audio.duration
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
      } · sesión ${snapshotRef.current ? "restaurada en pausa" : "vacía"}`);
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
  }, [recordPlaybackEvent, savePlaybackSnapshot]);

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
    const { currentTime, duration, playbackRate, readyState } = audio;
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

  // null means local media without a thumbnail. undefined uses the stream artwork.
  const publishMediaMetadata = useCallback((source: AudioSource | null, localThumbnail?: Blob | null) => {
    if (!navigator.mediaSession || typeof MediaMetadata !== "function") return;

    let artworkUrl: string | null = null;
    const metadata = source ? new MediaMetadata({
      title: source.audioTitle,
      artist: source.audioArtist,
      album: source.audioAlbum,
    }) : null;

    if (metadata) {
      try {
        if (localThumbnail !== undefined) {
          if (localThumbnail?.size) artworkUrl = URL.createObjectURL(localThumbnail);
          metadata.artwork = [artworkUrl
            ? { src: artworkUrl, type: localThumbnail?.type || undefined }
            : LOCAL_ARTWORK_FALLBACK];
        } else if (source?.audioThumbnail) {
          metadata.artwork = [{
            src: source.audioThumbnail.replace("w60-h60", "w300-h300"),
            sizes: "300x300",
            type: "image/jpeg",
          }];
        }
      } catch (error) {
        if (artworkUrl) URL.revokeObjectURL(artworkUrl);
        artworkUrl = null;
        if (localThumbnail !== undefined) metadata.artwork = [LOCAL_ARTWORK_FALLBACK];
        console.warn("Failed to set MediaSession artwork:", error);
      }
    }

    navigator.mediaSession.metadata = metadata;
    if (localArtworkUrl.current) URL.revokeObjectURL(localArtworkUrl.current);
    localArtworkUrl.current = artworkUrl;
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
      if (failure === "transient" && !retriedTrack.current && !pauseRequested.current) {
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
      setPlaybackIssue({ videoId: song.videoId, ageRestricted: failure === "age_restricted" });
    }).finally(() => {
      if (recovery.current === controller) recovery.current = null;
    });
    return true;
  }, [failTrackTransition]);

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
          if (name === "NotSupportedError" && handleRemoteFailure(audio)) return;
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
      if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;

      audio.currentTime = Math.min(audio.duration, Math.max(0, seconds));
      setCurrentTime(audio.currentTime);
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
      seekToTime((percent / 100) * activeAudio.current.duration);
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
   * Si no está cacheada, la descarga y la guarda. Devuelve "" si falla.
   */
  const resolveStreamUrl = useCallback(({ videoId }: Song): Promise<string> => {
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
          recordPlaybackEvent(`Petición de URL fallida · pista=${track}`);
          console.error("Error resolving stream URL:", error);
        }
        return "";
      })
      .finally(() => {
        if (inFlight.get(videoId) === request) inFlight.delete(videoId);
      });

    inFlight.set(videoId, request);
    return request;
  }, [recordPlaybackEvent]);

  const discardPreparedTrack = useCallback(() => {
    const prepared = preparedTrack.current;
    preparedTrack.current = null;
    if (prepared) releaseAudioSource(prepared.audio);
  }, []);

  const prepareNextAudio = useCallback(() => {
    const audio = activeAudio.current;
    const snapshot = snapshotRef.current;
    if (playingAudio.current !== audio || audio.paused || audio.ended || audio.loop ||
        !snapshot || loadedVideoId.current !== snapshot.track.videoId) return;

    const { playlist, index: currentIndex } = snapshot;
    const index = currentIndex + 1;
    const song = playlist[index]?.song;
    if (!song) return;

    const previous = preparedTrack.current;
    let attempt: PreparedTrack["attempt"] = 1;
    if (previous?.playlist === playlist && previous.index === index && previous.videoId === song.videoId) {
      if (snapshot.customPlaylistId || previous.status !== "failed" || previous.attempt === 2) return;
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

    if (snapshot.customPlaylistId) {
      void findLocalMedia(song.videoId).then((media) => {
        if (preparedTrack.current !== prepared) return;
        prepared.thumbnail = media?.thumbnail;
        load(media?.audio ? URL.createObjectURL(media.audio) : "");
      });
    } else {
      const url = streamCache.current.get(song.videoId);
      if (url) load(url);
      else void resolveStreamUrl(song).then(load);
    }
  }, [audioElements, discardPreparedTrack, recordPlaybackEvent, resolveStreamUrl]);

  // Los eventos de reproducción solo modifican el estado del elemento activo.
  useEffect(() => {
    const bindAudioEvents = (audio: HTMLAudioElement) => {
      const handleTimeUpdate = () => {
        if (performance.now() - lastMediaPositionAt.current >= 1000) {
          syncMediaPositionState();
        }
        if (trackTransition.current && !trackTransition.current.source) return;
        setCurrentTime(audio.currentTime);
        if (!audio.paused && Date.now() - lastSavedAt.current >= 5000) {
          savePlaybackSnapshot();
        }
        const prepared = preparedTrack.current;
        if (!activeCustomPlaylist.current && prepared?.status === "failed" && prepared.attempt === 1) {
          prepareNextAudio();
        }
        const initialPosition = firstProgressAfterPlaying.current;
        if (initialPosition !== null && !audio.paused && !audio.seeking && audio.currentTime > initialPosition) {
          firstProgressAfterPlaying.current = null;
          recordPlaybackEvent(`Primer avance · ${audio.currentTime.toFixed(2)} s`);
        }
      };

      const handleLoadedMetadata = (event: Event) => {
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
        if (!pauseRequested.current) {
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
        if (!trackTransition.current || trackTransition.current.source) {
          setCurrentTime(audio.currentTime);
          if (audio.paused) savePlaybackSnapshot();
        }
        syncMediaPositionState();
      };
      const handleError = () => {
        const transition = trackTransition.current;
        const error = audio.error;
        if (!error) return;
        recordPlaybackEvent(`error de audio · código=${error.code} · posición=${formatDiagnosticSeconds(audio.currentTime)}`);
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
  }, [audioElements, failTrackTransition, handleRemoteFailure, prepareNextAudio, recordAudioDuration, recordPlaybackEvent, savePlaybackSnapshot, syncMediaPlaybackState, syncMediaPositionState]);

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
      return;
    }

    const request = { videoid, playlistId };
    discardPreparedTrack();
    playlistRequestRef.current = request;
    setCurrentTrackIndex(0);
    setPlaylist([]);

    void getSongPlaylist(request)
      .then(({ playlist: items }) => {
        if (playlistRequestRef.current !== request) return;

        const seedIndex = items.findIndex(
          (item) => item.song.videoId === videoid,
        );
        setCurrentTrackIndex(seedIndex >= 0 ? seedIndex : 0);
        setPlaylist(items);
      })
      .catch((error) => {
        if (playlistRequestRef.current !== request) return;

        playlistRequestRef.current = null;
        console.error("Error loading song playlist:", error);
      });
  }, [discardPreparedTrack, selectCustomPlaylist]);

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
      trackTransition.current = null;
      awaitingRestore.current = false;
      setMediaPositionState();
      loadAudioSource(source.audioSrc);
      setIsPlaying(false);
      publishMediaMetadata(source);
      syncMediaPlaybackState();
    },
    [discardPreparedTrack, loadAudioSource, publishMediaMetadata, syncMediaPlaybackState],
  );

  /** Activa/desactiva la reproducción en bucle (propiedad nativa del Audio). */
  const toggleLoop = useCallback(() => {
    const audio = activeAudio.current;
    audio.loop = !audio.loop;
    if (audio.loop) discardPreparedTrack();
    setIsLooping(audio.loop);
  }, [discardPreparedTrack]);

  /**
   * Carga el stream de la selección más reciente y empieza a reproducirlo.
   */
  const startTrack = useCallback(
    (song: Song, autoAdvance: AutoAdvance | null = null, resumeAt: number | null = null,
      queueTarget?: { playlist: PlaylistItem[]; index: number }, isRetry = false) => {
      const request = ++streamRequest.current;
      recovery.current?.abort();
      recovery.current = null;
      retriedTrack.current = isRetry;
      setPlaybackIssue(null);
      if (!isRetry) playStartedAt.current = performance.now();
      const local = Boolean(activeCustomPlaylist.current);
      const audio = activeAudio.current;
      const prepared = preparedTrack.current;
      const preparedUrl = prepared?.url;
      const preparedHasBuffer = prepared && prepared.audio.readyState >= prepared.audio.HAVE_FUTURE_DATA;
      // En segundo plano, usa la fuente asignada aunque siga cargando.
      const usePreparedAudio = resumeAt === null && prepared && preparedUrl &&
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
        shouldPlay: true,
        playAttempt: null,
        retryOnPlay: false,
      };
      trackTransition.current = transition;
      awaitingRestore.current = false;
      pauseRequested.current = false;
      syncMediaPlaybackState();
      setIsPlaying(true);
      setIsFinish(false);
      setCurrentTime(resumeAt ?? 0);
      setDuration(0);

      const loadTrack = (url: string, preloadedAudio?: HTMLAudioElement, thumbnail?: Blob) => {
        if (request !== streamRequest.current || trackTransition.current !== transition) return;
        if (!url) {
          recordPlaybackEvent("No se obtuvo una URL de audio");
          failTrackTransition(transition);
          return;
        }

        transition.source = {
          audioSrc: url,
          audioTitle: song.title,
          audioArtist: getArtistNames(song),
          audioAlbum: song.album?.title,
          audioThumbnail: local ? undefined : song.thumbnail,
        };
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
        loadedVideoId.current = song.videoId;
        if (preloadedAudio) recordAudioDuration("activación precargada", preloadedAudio);
        if (resumeAt !== null) {
          activeAudio.current.currentTime = resumeAt;
          setCurrentTime(resumeAt);
        }

        if (transition.shouldPlay) playPendingTrack(transition);
        publishMediaMetadata(transition.source, local ? thumbnail ?? null : undefined);
        syncMediaPlaybackState();
        syncMediaPositionState();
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
        } else if (cachedUrl) loadTrack(cachedUrl);
        else void resolveStreamUrl(song).then(loadTrack);
      }
    },
    [
      discardPreparedTrack,
      failTrackTransition,
      loadAudioSource,
      playPendingTrack,
      publishMediaMetadata,
      recordAudioDuration,
      recordPlaybackEvent,
      resolveStreamUrl,
      syncMediaPlaybackState,
      syncMediaPositionState,
    ],
  );

  useLayoutEffect(() => {
    retryTrack.current = (song, position) => startTrack(song, null, position, undefined, true);
  }, [startTrack]);

  /** Reproduce la pista pendiente o reanuda la fuente actual. */
  const playPlayback = useCallback(() => {
    pauseRequested.current = false;
    const transition = trackTransition.current;
    if (transition?.retryOnPlay) {
      startTrack(transition.song, transition.autoAdvance, transition.resumeAt);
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
      startTrack(snapshot.track, null, snapshot.finished ? 0 : snapshot.position);
      return;
    }

    const audio = activeAudio.current;
    if (!audio.paused && !audio.ended) return;
    if (audio.ended) audio.currentTime = 0;
    playStartedAt.current = performance.now();
    activatePlaybackAudioSession();
    audio.play().catch((error) => {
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
    activeAudio.current.pause();
    syncMediaPlaybackState();
    syncMediaPositionState();
    savePlaybackSnapshot();
  }, [savePlaybackSnapshot, syncMediaPlaybackState, syncMediaPositionState]);

  const togglePlayPause = useCallback(() => {
    const audio = activeAudio.current;
    if (trackTransition.current?.shouldPlay ?? (!audio.paused && !audio.ended)) {
      pausePlayback();
    } else {
      playPlayback();
    }
  }, [pausePlayback, playPlayback]);

  const playPlaylistTrack = useCallback(
    (index: number, autoAdvance: AutoAdvance | null = null) => {
      const item = playlist[index];
      if (!item) return;

      setCurrentTrackIndex(index);
      setCurrentTrack(item.song);
      startTrack(item.song, autoAdvance, null, { playlist, index });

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
    [albumBrowseId, customPlaylistId, playlist, savePlaybackSnapshot, startTrack],
  );

  /** Reproduce la pista siguiente de la cola (si existe). */
  const advanceTrack = useCallback(
    (autoAdvance: AutoAdvance | null) => {
      const snapshot = snapshotRef.current;
      if (!snapshot) return;

      const nextIndex = snapshot.index + 1;
      if (autoAdvance) {
        recordPlaybackEvent(`Avance automático · siguiente=${Boolean(playlist[nextIndex])}`);
      }
      playPlaylistTrack(nextIndex, autoAdvance);
    },
    [playPlaylistTrack, playlist, recordPlaybackEvent],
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
    (song: Song, useArtistPlaylist = false) => {
      setIsPlayerViewOpen(true);
      const wasLocal = Boolean(activeCustomPlaylist.current);

      const playlistId = useArtistPlaylist
        ? song.playlistId || undefined
        : undefined;
      loadPlaylist(song, playlistId);
      const transition = trackTransition.current;
      if (wasLocal || (transition && !transition.source) || loadedVideoId.current !== song.videoId) {
        startTrack(song);
      }
    },
    [loadPlaylist, startTrack],
  );

  const playAlbum = useCallback(
    (browseId: string, songs: Song[], startIndex: number) => {
      const song = songs[startIndex];
      if (!song) return;

      playlistRequestRef.current = null;
      selectCustomPlaylist();
      setAlbumBrowseId(browseId);
      setPlaylist(songs.map((track, index) => ({
        index,
        params: "",
        playlistId: track.playlistId ?? "",
        song: track,
      })));
      setCurrentTrackIndex(startIndex);
      setCurrentTrack(song);
      setIsPlayerViewOpen(true);
      startTrack(song);
    },
    [selectCustomPlaylist, startTrack],
  );

  const playCustomPlaylist = useCallback((id: string, tracks: PlaylistItem[], startIndex: number) => {
    const item = tracks[startIndex];
    if (!item) return;

    playlistRequestRef.current = null;
    selectCustomPlaylist(id);
    setAlbumBrowseId(null);
    setPlaylist(tracks);
    setCurrentTrackIndex(startIndex);
    setCurrentTrack(item.song);
    setIsPlayerViewOpen(true);
    startTrack(item.song);
  }, [selectCustomPlaylist, startTrack]);

  const discardPlaybackRequests = useCallback(() => {
    discardPreparedTrack();
    playingAudio.current = null;
    streamRequest.current++;
    recovery.current?.abort();
    recovery.current = null;
    trackTransition.current = null;
    playlistRequestRef.current = null;
    streamRequestsInFlight.current.clear();
    streamCache.current.clear();
    rejectedSource.current = null;
  }, [discardPreparedTrack]);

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
    setPlaylist([]);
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
  }, [audioElements, discardPlaybackRequests, publishMediaMetadata, releasePlaybackAudioSession, selectCustomPlaylist]);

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
      playCustomPlaylist,
      stopCustomPlaylist,
      playSong,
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
      stopPlayback,
      isPlayerViewOpen,
      openPlayerView,
      closePlayerView,
    ],
  );

  return (
    <PlayerContext.Provider value={value}>
      {children}
    </PlayerContext.Provider>
  );
}
