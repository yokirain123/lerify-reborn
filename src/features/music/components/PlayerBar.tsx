import { Pause, Play, SkipBack, SkipForward, Volume2 } from "lucide-react";
import { usePlayerStore } from "../store/usePlayerStore";

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return "0:00";
  }

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);

  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
}

export function PlayerBar() {
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const volume = usePlayerStore((state) => state.volume);
  const currentTime = usePlayerStore((state) => state.currentTime);
  const duration = usePlayerStore((state) => state.duration);
  const togglePlay = usePlayerStore((state) => state.togglePlay);
  const nextTrack = usePlayerStore((state) => state.nextTrack);
  const previousTrack = usePlayerStore((state) => state.previousTrack);
  const setVolume = usePlayerStore((state) => state.setVolume);
  const setCurrentTime = usePlayerStore((state) => state.setCurrentTime);

  if (!currentTrack) {
    return (
      <footer className="fixed bottom-5 left-5 right-5 z-20 flex min-h-[76px] items-center justify-center rounded-[28px] border border-white/10 bg-[#09090b]/85 px-5 py-3 text-white/50 shadow-2xl backdrop-blur-3xl">
        <p>Select a track to start listening.</p>
      </footer>
    );
  }

  const progress = duration > 0 ? currentTime / duration : 0;

  function handleSeek(value: number) {
    const audio = document.querySelector("audio");

    if (!audio || !duration) return;

    const nextTime = value * duration;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  }

  return (
    <footer className="fixed bottom-5 left-5 right-5 z-20 grid min-h-[76px] grid-cols-[1fr_auto_1fr] items-center rounded-[28px] border border-white/10 bg-[#09090b]/85 px-5 py-3 shadow-2xl backdrop-blur-3xl">
      <div className="flex min-w-0 items-center gap-3">
        <img
          src={currentTrack.coverUrl}
          alt={currentTrack.title}
          className="h-[52px] w-[52px] rounded-2xl object-cover"
        />

        <div className="grid min-w-0 gap-1">
          <strong className="truncate">{currentTrack.title}</strong>
          <span className="truncate text-sm text-white/50">
            {currentTrack.artist}
          </span>
        </div>
      </div>

      <div className="grid min-w-[320px] justify-items-center gap-2">
        <div className="flex items-center gap-2.5">
          <button
            className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white/75 transition hover:bg-white/15 hover:text-white"
            onClick={previousTrack}
          >
            <SkipBack size={18} />
          </button>

          <button
            className="grid h-[52px] w-[52px] place-items-center rounded-full bg-white text-[#08080a]"
            onClick={togglePlay}
          >
            {isPlaying ? <Pause size={22} /> : <Play size={22} />}
          </button>

          <button
            className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white/75 transition hover:bg-white/15 hover:text-white"
            onClick={nextTrack}
          >
            <SkipForward size={18} />
          </button>
        </div>

        <div className="grid grid-cols-[42px_minmax(220px,420px)_42px] items-center gap-2.5">
          <span className="text-xs tabular-nums text-white/40">
            {formatTime(currentTime)}
          </span>

          <input
            className="w-full accent-[#88b4fc]"
            type="range"
            min="0"
            max="1"
            step="0.001"
            value={progress}
            onChange={(event) => handleSeek(Number(event.target.value))}
          />

          <span className="text-xs tabular-nums text-white/40">
            {formatTime(duration)}
          </span>
        </div>
      </div>

      <div className="ml-auto flex w-[220px] items-center gap-2.5 text-white/60">
        <Volume2 size={18} />

        <input
          className="w-full accent-[#88b4fc]"
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          onChange={(event) => setVolume(Number(event.target.value))}
        />
      </div>
    </footer>
  );
}