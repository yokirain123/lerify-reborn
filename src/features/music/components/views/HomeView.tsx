import { TrackList } from "../TrackList";

type HomeViewProps = {
  onOpenSearch: () => void;
  onOpenLibrary: () => void;
};

export function HomeView({ onOpenSearch, onOpenLibrary }: HomeViewProps) {
  return (
    <div className="grid gap-5">
      <section className="min-h-[280px] rounded-[32px] border border-white/10 bg-white/[0.04] bg-[linear-gradient(135deg,rgba(255,255,255,0.13),rgba(255,255,255,0.035))] p-10">
        <p className="mb-5 text-xs font-extrabold uppercase tracking-[0.18em] text-[#88b4fc]">
          Reborn from silence
        </p>

        <h2 className="m-0 max-w-3xl text-[clamp(48px,7vw,86px)] font-black leading-[0.88] tracking-[-0.09em]">
          Your music space, rebuilt.
        </h2>

        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/60">
          This is the first working Lerify Reborn player prototype. Choose a
          demo track below and test playback.
        </p>

        <div className="mt-8 flex gap-3">
          <button
            className="rounded-full bg-white px-5 py-3 font-extrabold text-[#08080a]"
            onClick={onOpenSearch}
          >
            Search music
          </button>

          <button
            className="rounded-full bg-white/10 px-5 py-3 font-extrabold text-white transition hover:bg-white/15"
            onClick={onOpenLibrary}
          >
            Open library
          </button>
        </div>
      </section>

      <TrackList />
    </div>
  );
}