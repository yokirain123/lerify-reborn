export function SettingsView() {
  return (
    <section className="grid gap-5">
      <div className="rounded-[32px] border border-white/10 bg-white/[0.04] bg-[linear-gradient(135deg,rgba(255,255,255,0.12),rgba(255,255,255,0.035))] p-8">
        <p className="mb-5 text-xs font-extrabold uppercase tracking-[0.18em] text-[#88b4fc]">
          Settings
        </p>

        <h2 className="m-0 max-w-4xl text-[clamp(42px,6vw,78px)] font-black leading-[0.92] tracking-[-0.08em]">
          Provider setup.
        </h2>

        <p className="mt-6 max-w-2xl text-[17px] leading-relaxed text-white/60">
          Later this page will let you choose metadata and audio providers. For
          now, Lerify Reborn uses mock demo tracks.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3.5">
        <article className="min-h-[180px] rounded-[26px] border border-white/10 bg-white/[0.055] p-5">
          <span className="text-xs font-black uppercase tracking-[0.12em] text-[#88b4fc]">
            Metadata Provider
          </span>
          <strong className="mt-5 block text-2xl tracking-[-0.05em]">
            Mock Metadata
          </strong>
          <p className="mt-2.5 leading-relaxed text-white/50">
            Searches local demo track metadata.
          </p>
        </article>

        <article className="min-h-[180px] rounded-[26px] border border-white/10 bg-white/[0.055] p-5">
          <span className="text-xs font-black uppercase tracking-[0.12em] text-[#88b4fc]">
            Audio Provider
          </span>
          <strong className="mt-5 block text-2xl tracking-[-0.05em]">
            Mock Audio
          </strong>
          <p className="mt-2.5 leading-relaxed text-white/50">
            Returns demo stream URLs for playback testing.
          </p>
        </article>

        <article className="min-h-[180px] rounded-[26px] border border-white/10 bg-white/[0.055] p-5">
          <span className="text-xs font-black uppercase tracking-[0.12em] text-[#88b4fc]">
            Player Engine
          </span>
          <strong className="mt-5 block text-2xl tracking-[-0.05em]">
            HTML Audio
          </strong>
          <p className="mt-2.5 leading-relaxed text-white/50">
            Uses a single global audio element inside React.
          </p>
        </article>
      </div>
    </section>
  );
}