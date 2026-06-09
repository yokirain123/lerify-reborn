import {
  HashRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";

import { AudioEngine } from "./features/music/components/AudioEngine";
import { PlayerBar } from "./features/music/components/PlayerBar";

import { AlbumView } from "./features/music/components/views/AlbumView";
import { ArtistView } from "./features/music/components/views/ArtistView";
import { HomeView } from "./features/music/components/views/HomeView";
import { LibraryView } from "./features/music/components/views/LibraryView";
import { SearchView } from "./features/music/components/views/SearchView";
import { SettingsView } from "./features/music/components/views/SettingsView";

type AppPage = "home" | "search" | "library" | "settings";

const pages: { id: AppPage; label: string; path: string }[] = [
  { id: "home", label: "Home", path: "/home" },
  { id: "search", label: "Search", path: "/search" },
  { id: "library", label: "Library", path: "/library" },
  { id: "settings", label: "Settings", path: "/settings" },
];

function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();

  function getActivePage(): AppPage {
    if (location.pathname.startsWith("/search")) return "search";
    if (location.pathname.startsWith("/artist")) return "search";
    if (location.pathname.startsWith("/album")) return "search";
    if (location.pathname.startsWith("/library")) return "library";
    if (location.pathname.startsWith("/settings")) return "settings";

    return "home";
  }

  const activePage = getActivePage();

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
              type="button"
              className={`rounded-2xl px-3.5 py-3 text-left transition ${
                activePage === page.id
                  ? "bg-white/10 text-white"
                  : "bg-transparent text-white/50 hover:bg-white/10 hover:text-white"
              }`}
              onClick={() => navigate(page.path)}
            >
              {page.label}
            </button>
          ))}
        </nav>
      </aside>

      <section className="relative z-10 min-h-0 overflow-auto rounded-[34px] border border-white/10 bg-[#0c0c10]/70 p-7 shadow-2xl backdrop-blur-3xl">
        <Routes>
          <Route path="/" element={<Navigate to="/home" replace />} />

          <Route
            path="/home"
            element={
              <HomeView
                onOpenSearch={() => navigate("/search")}
                onOpenLibrary={() => navigate("/library")}
              />
            }
          />

          <Route path="/search" element={<SearchView />} />
          <Route path="/artist/:artistId/:artistName" element={<ArtistView />} />
          <Route path="/album/:albumId/:albumTitle" element={<AlbumView />} />
          <Route path="/library" element={<LibraryView />} />
          <Route path="/settings" element={<SettingsView />} />

          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
      </section>

      <AudioEngine />
      <PlayerBar />
    </main>
  );
}

function App() {
  return (
    <HashRouter>
      <AppShell />
    </HashRouter>
  );
}

export default App;