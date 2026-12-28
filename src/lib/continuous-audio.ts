import type { PlaylistItem } from "@/interface/songPlaylist";
import type { Song } from "@/interface/song";
import { isTransientPlaybackError, PlaybackHttpError } from "@/lib/playback-request";

const AAC_MP4 = 'audio/mp4; codecs="mp4a.40.2"';
const MAX_TRACK_BYTES = 16 * 1024 * 1024;
const BUFFER_AHEAD = 35;

export interface AudioTrackRange {
  song: Song;
  start: number;
  end: number;
  offset: number;
}

export interface ContinuousQueue {
  playlist: PlaylistItem[];
  index: number;
}

interface Mp4Fragment {
  start: number;
  end: number;
}

interface PreparedAudio {
  song: Song;
  data: Uint8Array<ArrayBuffer>;
  initializationEnd: number;
  fragments: Mp4Fragment[];
  duration: number;
}

export function supportsContinuousAudio() {
  return new URLSearchParams(window.location.search).get("continuousPlayback") !== "0" &&
    typeof MediaSource !== "undefined" && typeof AbortSignal.any === "function" &&
    MediaSource.isTypeSupported(AAC_MP4);
}

function readIndexDuration(view: DataView, start: number, end: number) {
  if (end - start < 24) return 0;
  const version = view.getUint8(start);
  if (version !== 0 && version !== 1) return 0;
  const timescale = view.getUint32(start + 8);
  const countOffset = start + (version === 0 ? 22 : 30);
  if (timescale === 0 || countOffset + 2 > end) return 0;
  const count = view.getUint16(countOffset);
  const first = countOffset + 2;
  if (first + count * 12 > end) return 0;

  let duration = 0;
  for (let index = 0; index < count; index++) duration += view.getUint32(first + index * 12 + 4);
  return duration / timescale;
}

function readFragmentedMp4(song: Song, bytes: Uint8Array<ArrayBuffer>): PreparedAudio {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fragments: Mp4Fragment[] = [];
  let initializationEnd = 0;
  let duration = 0;
  for (let offset = 0; offset + 8 <= bytes.length;) {
    const size = view.getUint32(offset);
    if (size < 8 || size > bytes.length - offset) throw new Error("Invalid MP4 box size");
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (offset === 0 && type !== "ftyp") throw new Error("Expected an MP4 file");
    if (type === "moov") initializationEnd = offset + size;
    if (type === "sidx" && !duration) duration = readIndexDuration(view, offset + 8, offset + size);
    if (type === "moof") {
      const previous = fragments.at(-1);
      if (previous) previous.end = offset;
      fragments.push({ start: offset, end: bytes.length });
    }
    offset += size;
  }
  if (!initializationEnd || !fragments.length || !duration) throw new Error("Expected indexed fragmented MP4 audio");
  return { song, data: bytes, initializationEnd, fragments, duration };
}

async function fetchTrack(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]) });
  if (!response.ok) {
    await response.body?.cancel();
    throw new PlaybackHttpError(response.status);
  }
  if (!response.body || Number(response.headers.get("Content-Length")) > MAX_TRACK_BYTES) {
    await response.body?.cancel();
    throw new Error("Could not buffer the audio track");
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_TRACK_BYTES) throw new Error("Track exceeds the preview buffer limit");
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }

  const data = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.length;
  }
  return data;
}

function sourceOperation(
  target: EventTarget,
  success: string,
  failures: readonly string[],
  signal: AbortSignal,
  start?: () => void,
) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);

    const cleanup = () => {
      target.removeEventListener(success, complete);
      for (const failure of failures) target.removeEventListener(failure, fail);
      signal.removeEventListener("abort", cancel);
    };
    const complete = () => {
      cleanup();
      resolve();
    };
    const fail = (event: Event) => {
      cleanup();
      reject(new Error(`MediaSource ${event.type}`));
    };
    const cancel = () => {
      cleanup();
      reject(signal.reason);
    };

    target.addEventListener(success, complete);
    for (const failure of failures) target.addEventListener(failure, fail);
    signal.addEventListener("abort", cancel);
    try {
      start?.();
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

export class ContinuousAudio {
  private readonly source = new MediaSource();
  private readonly controller = new AbortController();
  private buffer: SourceBuffer | null = null;
  private readonly ranges: AudioTrackRange[] = [];
  private readonly prefetched = new Map<number, Promise<PreparedAudio | { error: unknown }>>();
  private pending: { audio: PreparedAudio; fragment: number } | undefined;
  private retainedStart = 0;
  readonly url = URL.createObjectURL(this.source);
  queue: ContinuousQueue | undefined;
  current: AudioTrackRange | undefined;
  filling = false;
  failedNext = false;
  finished = false;

  get last() {
    return this.ranges.at(-1);
  }

  get hasUnappendedAudio() {
    return this.pending !== undefined;
  }

  rangeAt(time: number) {
    return this.ranges.find((range) => time < range.end) ?? this.last;
  }

  rangeFor(index: number) {
    const firstIndex = this.queue?.index;
    if (firstIndex === undefined) return;
    return this.ranges.find((range) => firstIndex + range.offset === index);
  }

  isBuffered(time: number) {
    const ranges = this.buffer?.buffered;
    if (!ranges || time < this.retainedStart) return false;
    for (let index = 0; index < ranges.length; index++) {
      if (time >= ranges.start(index) - 0.001 && time < ranges.end(index)) return true;
    }
    return false;
  }

  prefetch(offset: number, song: Song, resolve: () => Promise<string>, onRetry: (error: unknown) => void) {
    if (this.prefetched.has(offset)) return;
    const prepare = () => resolve().then((url) => this.prepare(song, url));
    const task = prepare().catch((error: unknown) => {
      if (this.controller.signal.aborted || !isTransientPlaybackError(error)) throw error;
      onRetry(error);
      return prepare();
    }).catch((error: unknown) => ({ error }));
    this.prefetched.set(offset, task);
  }

  async appendPrefetched(offset: number, time: number) {
    const audio = await this.prefetched.get(offset);
    this.prefetched.delete(offset);
    if (!audio) throw new Error("Could not prefetch the next audio track");
    if ("error" in audio) throw audio.error;
    return this.appendPrepared(audio, time);
  }

  async append(song: Song, url: string) {
    return this.appendPrepared(await this.prepare(song, url), 0);
  }

  private async prepare(song: Song, url: string) {
    if (!url) throw new Error("Missing audio URL");
    const data = await fetchTrack(url, this.controller.signal);
    return readFragmentedMp4(song, data);
  }

  private async appendPrepared(audio: PreparedAudio, time: number) {
    const { signal } = this.controller;
    if (this.source.readyState !== "open") {
      await sourceOperation(this.source, "sourceopen", ["sourceclose"],
        AbortSignal.any([signal, AbortSignal.timeout(5_000)]));
    }
    signal.throwIfAborted();
    if (!this.buffer) {
      this.buffer = this.source.addSourceBuffer(AAC_MP4);
      this.buffer.mode = "sequence";
    }

    const last = this.last;
    const start = last?.end ?? 0;
    const track = { song: audio.song, start, end: start + audio.duration, offset: (last?.offset ?? -1) + 1 };
    await this.appendBytes(audio.data.subarray(0, audio.initializationEnd));
    this.pending = { audio, fragment: 0 };
    this.ranges.push(track);
    try {
      await this.fillBuffer(time);
    } catch (error) {
      this.pending = undefined;
      this.ranges.pop();
      throw error;
    }
    this.current ??= track;
    return track;
  }

  private async appendBytes(data: Uint8Array<ArrayBuffer>) {
    const buffer = this.buffer;
    if (!buffer) throw new Error("MediaSource is not open");
    await sourceOperation(buffer, "updateend", ["error", "abort"], this.controller.signal,
      () => buffer.appendBuffer(data));
  }

  async fillBuffer(time: number) {
    const buffer = this.buffer;
    const pending = this.pending;
    const last = this.last;
    if (!buffer || !last) return false;
    const ranges = buffer.buffered;
    let end = ranges.length > 0 ? ranges.end(ranges.length - 1) : 0;
    if (pending) {
      const { audio } = pending;
      while (pending.fragment < audio.fragments.length && (pending.fragment === 0 || end < time + BUFFER_AHEAD)) {
        const { start, end: endByte } = audio.fragments[pending.fragment];
        await this.appendBytes(audio.data.subarray(start, endByte));
        const updated = buffer.buffered;
        const nextEnd = updated.length ? updated.end(updated.length - 1) : 0;
        if (nextEnd <= end || updated.start(updated.length - 1) > Math.max(last.start, end) + 0.05) {
          throw new Error("Audio segments did not form a continuous range");
        }
        pending.fragment++;
        end = nextEnd;
      }
      if (pending.fragment === audio.fragments.length) {
        last.end = end;
        this.pending = undefined;
      }
    }
    return !this.pending && end < time + BUFFER_AHEAD;
  }

  async evictPlayed(time: number) {
    const buffer = this.buffer;
    const keepFrom = time - 25;
    if (!buffer || keepFrom < this.retainedStart + 10) return;
    this.retainedStart = keepFrom;
    while (this.ranges.length > 1 && this.ranges[0] !== this.current && this.ranges[0].end <= keepFrom) {
      this.ranges.shift();
    }
    await sourceOperation(buffer, "updateend", ["error", "abort"], this.controller.signal,
      () => buffer.remove(0, keepFrom));
  }

  finish() {
    if (this.finished || this.source.readyState !== "open") return;
    this.source.endOfStream();
    this.finished = true;
  }

  dispose() {
    this.controller.abort();
    this.prefetched.clear();
    this.pending = undefined;
    URL.revokeObjectURL(this.url);
  }
}
