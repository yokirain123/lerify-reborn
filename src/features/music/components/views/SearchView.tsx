import { Search } from "lucide-react";
import { useState } from "react";
import { musicService } from "../../services";
import { usePlayerStore } from "../../store/usePlayerStore";
import type { Track } from "../../types/music";

export function SearchView() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Track[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const playTrack = usePlayerStore((state) => state.playTrack);
  const togglePlay = usePlayerStore((state) => state.togglePlay);
  const setQueue = usePlayerStore((state) => state.setQueue);

  async function handleSearch() {
    setIsSearching(true);

    try {
      const tracks = await musicService.search(query);
      setResults(tracks);
      setQueue(tracks);
    } finally {
      setIsSearching(false);
    }
  }

  function handlePlay(track: Track) {
    if (currentTrack?.id === track.id) {
      togglePlay();
      return;
    }

    playTrack(track);
  }

  return (
    <section className="grid gap-5">
      <div className="rounded-[32px] border border-white/10 bg-white/[0.04] bg-[linear-gradient(135deg,rgba(255,255,255,0.12),rgba(255,255,255,0.035))] p-8">
        <p className="mb-5 text-xs font-extrabold uppercase tracking-[0.18em] text-[#88b4fc]">
          Search
        </p>

        <h2 className="m-0 max-w-4xl text-[clamp(42px,6vw,78px)] font-black leading-[0.92] tracking-[-0.08em]">
          Find something to play.
        </h2>

        <p className="mt-6 max-w-2xl text-[17px] leading-relaxed text-white/60">
          For now this searches the demo library. Later this will connect to
          real metadata and audio providers.
        </p>
      </div>

      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-3xl border border-white/10 bg-white/[0.055] py-3 pl-5 pr-3 text-white/60">
        <Search size={20} />

        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              handleSearch();
            }
          }}
          placeholder="Search by track, artist, or album..."
          className="min-w-0 border-0 bg-transparent text-white outline-none placeholder:text-white/35"
        />

        <button
          onClick={handleSearch}
          disabled={isSearching}
          className="rounded-2xl bg-white px-5 py-3 font-extrabold text-[#08080a] disabled:opacity-50"
        >
          {isSearching ? "Searching..." : "Search"}
        </button>
      </div>

      <div className="grid gap-2.5">
        {results.length === 0 ? (
          <div className="grid min-h-[220px] place-items-center rounded-[28px] border border-white/10 bg-white/[0.045] p-7 text-center">
            <div>
              <h3 className="m-0 text-2xl font-black">No results yet</h3>
              <p className="mt-2 text-white/50">
                Try searching for “SoundHelix”, “Song”, or “Demo”.
              </p>
            </div>
          </div>
        ) : (
          results.map((track) => {
            const isActive = currentTrack?.id === track.id;
            const label = isActive && isPlaying ? "Pause" : "Play";

            return (
              <button
                key={track.id}
                className={`grid w-full grid-cols-[58px_minmax(0,1fr)_minmax(120px,220px)_auto] items-center gap-3.5 rounded-[20px] border-0 p-3 text-left text-white transition ${
                  isActive ? "bg-white/10" : "bg-white/[0.045] hover:bg-white/10"
                }`}
                onClick={() => handlePlay(track)}
              >
                <img
                  src={track.coverUrl}
                  alt={track.title}
                  className="h-[58px] w-[58px] rounded-2xl object-cover"
                />

                <div className="grid min-w-0 gap-1">
                  <strong className="truncate">{track.title}</strong>
                  <span className="truncate text-white/50">{track.artist}</span>
                </div>

                <small className="truncate text-white/50">{track.album}</small>

                <b className="rounded-full bg-white px-3 py-2 text-xs text-[#08080a]">
                  {label}
                </b>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}