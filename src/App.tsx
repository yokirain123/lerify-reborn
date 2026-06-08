import { useState } from "react";
import { AudioEngine } from "./features/music/components/AudioEngine";
import { PlayerBar } from "./features/music/components/PlayerBar";
import { HomeView } from "./features/music/components/views/HomeView";
import { LibraryView } from "./features/music/components/views/LibraryView";
import { SearchView } from "./features/music/components/views/SearchView";
import { SettingsView } from "./features/music/components/views/SettingsView";

type AppPage = "home" | "search" | "library" | "settings";

const pages: { id: AppPage; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "search", label: "Search" },
  { id: "library", label: "Library" },
  { id: "settings", label: "Settings" },
];

function App() {
  const [activePage, setActivePage] = useState<AppPage>("home");

  return (
    <main className="relative grid h-screen w-screen grid-cols-[260px_minmax(0,1fr)] gap-5 overflow-hidden bg-[#08080a] p-5 pb-28 text-white">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(136,180,252,0.24),transparent_32rem),radial-gradient(circle_at_85%_90%,rgba(168,85,247,0.2),transparent_30rem)]" />

      <aside className="relative z-10 overflow-hidden rounded-[30px] border border-white/10 bg-[#0c0c10]/70 p-5 shadow-2xl backdrop-blur-3xl">
        <div className="mb-8 flex items-center gap-3.5">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-xl font-black text-[#08080a]">
            L
          </div>

          <div>
            <h1 className="m-0 text-lg font-bold tracking-tight">
              Lerify Reborn
            </h1>
            <p className="mt-1 text-xs text-white/45">
              Desktop music client
            </p>
          </div>
        </div>

        <nav className="grid gap-2.5">
          {pages.map((page) => (
            <button
              key={page.id}
              className={`rounded-2xl px-3.5 py-3 text-left transition ${
                activePage === page.id
                  ? "bg-white/10 text-white"
                  : "bg-transparent text-white/50 hover:bg-white/10 hover:text-white"
              }`}
              onClick={() => setActivePage(page.id)}
            >
              {page.label}
            </button>
          ))}
        </nav>
      </aside>

      <section className="relative z-10 min-h-0 overflow-auto rounded-[34px] border border-white/10 bg-[#0c0c10]/70 p-7 shadow-2xl backdrop-blur-3xl">
        {activePage === "home" && (
          <HomeView
            onOpenSearch={() => setActivePage("search")}
            onOpenLibrary={() => setActivePage("library")}
          />
        )}

        {activePage === "search" && <SearchView />}
        {activePage === "library" && <LibraryView />}
        {activePage === "settings" && <SettingsView />}
      </section>

      <AudioEngine />
      <PlayerBar />
    </main>
  );
}

export default App;