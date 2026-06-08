import { TrackList } from "../TrackList";

export function LibraryView() {
  return (
    <section className="grid gap-5">
      <div className="rounded-[32px] border border-white/10 bg-white/[0.04] bg-[linear-gradient(135deg,rgba(255,255,255,0.12),rgba(255,255,255,0.035))] p-8">
        <p className="mb-5 text-xs font-extrabold uppercase tracking-[0.18em] text-[#88b4fc]">
          Library
        </p>

        <h2 className="m-0 max-w-4xl text-[clamp(42px,6vw,78px)] font-black leading-[0.92] tracking-[-0.08em]">
          Your demo library.
        </h2>

        <p className="mt-6 max-w-2xl text-[17px] leading-relaxed text-white/60">
          This page currently displays the demo tracks. Later it can show saved
          songs, playlists, albums, and provider-based libraries.
        </p>
      </div>

      <TrackList />
    </section>
  );
}