import { useEffect, useRef } from "react";
import { usePlayerStore } from "../store/usePlayerStore";

export function AudioEngine() {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const volume = usePlayerStore((state) => state.volume);
  const pause = usePlayerStore((state) => state.pause);
  const nextTrack = usePlayerStore((state) => state.nextTrack);
  const setCurrentTime = usePlayerStore((state) => state.setCurrentTime);
  const setDuration = usePlayerStore((state) => state.setDuration);

  useEffect(() => {
    const audio = audioRef.current;

    if (!audio || !currentTrack) return;

    if (audio.src !== currentTrack.streamUrl) {
      audio.src = currentTrack.streamUrl;
      audio.currentTime = 0;
    }

    if (isPlaying) {
      audio.play().catch((error) => {
        console.error("Playback failed:", error);
        pause();
      });
    }
  }, [currentTrack, isPlaying, pause]);

  useEffect(() => {
    const audio = audioRef.current;

    if (!audio) return;

    if (isPlaying) {
      audio.play().catch((error) => {
        console.error("Resume failed:", error);
        pause();
      });
    } else {
      audio.pause();
    }
  }, [isPlaying, pause]);

  useEffect(() => {
    const audio = audioRef.current;

    if (!audio) return;

    audio.volume = volume;
  }, [volume]);

  return (
    <audio
      ref={audioRef}
      onTimeUpdate={(event) => {
        setCurrentTime(event.currentTarget.currentTime);
      }}
      onLoadedMetadata={(event) => {
        setDuration(event.currentTarget.duration);
      }}
      onEnded={nextTrack}
      onError={() => {
        console.error("Audio playback failed.");
        pause();
      }}
    />
  );
}