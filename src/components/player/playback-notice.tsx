import { usePlayer } from "@/hooks/usePlayer";

export function PlaybackNotice() {
  const { currentTrack, playbackIssue, togglePlayPause } = usePlayer();
  if (!currentTrack || playbackIssue?.videoId !== currentTrack.videoId) return null;

  const youtubeUrl = new URL("https://www.youtube.com/watch");
  youtubeUrl.searchParams.set("v", currentTrack.videoId);

  return (
    <div role="status" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-3 pb-2 text-center text-sm">
      {playbackIssue.ageRestricted ? (
        <>
          <span>Esta canción tiene restricción de edad.</span>
          <a className="underline" href={youtubeUrl.href} target="_blank" rel="noreferrer">
            Abrir en YouTube
          </a>
        </>
      ) : (
        <>
          <span>No se pudo reproducir el audio.</span>
          <button type="button" className="underline" onClick={togglePlayPause}>Reintentar</button>
        </>
      )}
    </div>
  );
}
