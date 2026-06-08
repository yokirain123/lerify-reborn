import { Pause, Play } from "lucide-react";
import { demoTracks } from "../data/demoTracks";
import { usePlayerStore } from "../store/usePlayerStore";

export function TrackList() {
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const playTrack = usePlayerStore((state) => state.playTrack);
  const togglePlay = usePlayerStore((state) => state.togglePlay);
  const setQueue = usePlayerStore((state) => state.setQueue);

  function handleTrackClick(trackId: string) {
    const track = demoTracks.find((item) => item.id === trackId);
    if (!track) return;

    setQueue(demoTracks);

    if (currentTrack?.id === track.id) {
      togglePlay();
      return;
    }

    playTrack(track);
  }

  return (
    <section className="rounded-[30px] border border-white/10 bg-white/[0.045] p-6">
      <div className="mb-5 flex items-end justify-between gap-5">
        <div>
          <p className="mb-4 text-xs font-extrabold uppercase tracking-[0.18em] text-[#88b4fc]">
            Demo library
          </p>
          <h2 className="m-0 text-3xl font-black tracking-[-0.05em]">
            Try the player
          </h2>
        </div>

        <span className="text-sm text-white/40">{demoTracks.length} tracks</span>
      </div>

      <div className="grid gap-2.5">
        {demoTracks.map((track) => {
          const isActive = currentTrack?.id === track.id;
          const showPause = isActive && isPlaying;

          return (
            <button
              key={track.id}
              className={`grid w-full grid-cols-[36px_54px_minmax(0,1fr)_minmax(140px,220px)_60px] items-center gap-3.5 rounded-[18px] border-0 px-3.5 py-2.5 text-left text-white transition ${
                isActive ? "bg-white/10" : "bg-transparent hover:bg-white/10"
              }`}
              onClick={() => handleTrackClick(track.id)}
            >
              <span className="grid place-items-center text-white/60">
                {showPause ? <Pause size={16} /> : <Play size={16} />}
              </span>

              <img
                src={track.coverUrl}
                alt={track.title}
                className="h-[54px] w-[54px] rounded-[14px] object-cover"
              />

              <div className="grid min-w-0 gap-1">
                <strong className="truncate">{track.title}</strong>
                <small className="truncate text-white/50">{track.artist}</small>
              </div>

              <span className="truncate text-white/50">{track.album}</span>

              <span className="text-right text-sm text-white/50">
                {track.duration}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}