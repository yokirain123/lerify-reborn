import { Mic2, Search } from "lucide-react";
import { useEffect, useState } from "react";
import type { SyntheticEvent } from "react";
import { useNavigate } from "react-router-dom";

import { youtubeMusicService } from "../../services";
import { usePlayerStore } from "../../store/usePlayerStore";
import type { Track } from "../../types/music";

type YtDlpEntry = {
  id: string;
  title?: string;
  uploader?: string;
  channel?: string;
  duration?: number;
  thumbnail?: string;
  thumbnails?: { url: string }[];

  cleanTitle?: string;
  cleanArtist?: string;
  mbid?: string;
  releaseMbid?: string;
  releaseGroupMbid?: string;
  album?: string;
  year?: string;
  coverUrl?: string;
  metadataSource?: "listenbrainz" | "musicbrainz" | "youtube";
};

type ArtistResult = {
  id: string;
  name: string;
  type?: string;
  country?: string;
  disambiguation?: string;
  score?: number;
  imageUrl?: string;
};

type AlbumResult = {
  id: string;
  title: string;
  artist: string;
  type?: string;
  firstReleaseDate?: string;
  coverUrl?: string;
  score?: number;
};

type CatalogSearchResult = {
  songs: YtDlpEntry[];
  artists: ArtistResult[];
  albums: AlbumResult[];
};

type CatalogResponse = {
  ok: boolean;
  results?: CatalogSearchResult;
  error?: string;
};

function formatDuration(seconds?: number): string {
  if (!seconds) return "?:??";

  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);

  return `${m}:${s.toString().padStart(2, "0")}`;
}

function fallbackThumbnail(entry: YtDlpEntry): string {
  if (entry.coverUrl) return entry.coverUrl;
  if (entry.thumbnail) return entry.thumbnail;

  if (entry.thumbnails && entry.thumbnails.length > 0) {
    const mid = entry.thumbnails[Math.floor(entry.thumbnails.length / 2)];
    return mid.url;
  }

  return `https://i.ytimg.com/vi/${entry.id}/mqdefault.jpg`;
}

function ytEntryToTrack(entry: YtDlpEntry): Track {
  return {
    id: `yt-${entry.id}`,
    title: entry.cleanTitle ?? entry.title ?? entry.id,
    artist:
      entry.cleanArtist ??
      entry.uploader ??
      entry.channel ??
      "Unknown Artist",
    album: entry.album
      ? entry.year
        ? `${entry.album} • ${entry.year}`
        : entry.album
      : "YouTube",
    coverUrl: fallbackThumbnail(entry),
    streamUrl: `yt-dlp:${entry.id}`,
    duration: formatDuration(entry.duration),
    source:
      entry.metadataSource === "listenbrainz"
        ? "YouTube + ListenBrainz"
        : entry.metadataSource === "musicbrainz"
        ? "YouTube + MusicBrainz"
        : "YouTube",
  };
}

function safeFallbackImage(event: SyntheticEvent<HTMLImageElement>) {
  event.currentTarget.onerror = null;
  event.currentTarget.src = "/fallback-cover.png";
}

function artistRoute(artist: ArtistResult) {
  return `/artist/${artist.id}/${encodeURIComponent(artist.name)}`;
}

function albumRoute(album: AlbumResult) {
  return `/album/${album.id}/${encodeURIComponent(album.title)}`;
}

export function SearchView() {
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [songs, setSongs] = useState<Track[]>([]);
  const [artists, setArtists] = useState<ArtistResult[]>([]);
  const [albums, setAlbums] = useState<AlbumResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const playTrack = usePlayerStore((state) => state.playTrack);
  const togglePlay = usePlayerStore((state) => state.togglePlay);
  const setQueue = usePlayerStore((state) => state.setQueue);

  const mainArtist = artists[0];
  const mainSongs = songs.slice(0, 8);
  const mainAlbums = albums.slice(0, 12);

  async function searchCatalog(value: string) {
    const searchQuery = value.trim();

    if (!searchQuery) {
      return {
        mappedSongs: [],
        safeArtists: [],
        safeAlbums: [],
      };
    }

    if (!window.ytBridge?.searchCatalog) {
      throw new Error("Search bridge is not available. Restart Electron.");
    }

    const response = (await window.ytBridge.searchCatalog(
      searchQuery
    )) as CatalogResponse;

    if (!response.ok) {
      throw new Error(response.error ?? "Search failed.");
    }

    const result = response.results;

    const safeSongs = Array.isArray(result?.songs) ? result.songs : [];
    const safeArtists = Array.isArray(result?.artists) ? result.artists : [];
    const safeAlbums = Array.isArray(result?.albums) ? result.albums : [];

    const mappedSongs = safeSongs.map(ytEntryToTrack);

    return {
      mappedSongs,
      safeArtists,
      safeAlbums,
    };
  }

  async function performSearch(value: string) {
    const searchQuery = value.trim();

    if (!searchQuery) {
      setSongs([]);
      setArtists([]);
      setAlbums([]);
      setError(null);
      return;
    }

    setIsSearching(true);
    setError(null);

    try {
      const { mappedSongs, safeArtists, safeAlbums } = await searchCatalog(
        searchQuery
      );

      setSongs(mappedSongs);
      setArtists(safeArtists);
      setAlbums(safeAlbums);
      setQueue(mappedSongs);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSearching(false);
    }
  }

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      performSearch(query);
    }, 750);

    return () => window.clearTimeout(timeout);
  }, [query]);

  async function handlePlay(track: Track) {
    if (currentTrack?.id === track.id) {
      togglePlay();
      return;
    }

    if (track.streamUrl.startsWith("yt-dlp:")) {
      setResolvingId(track.id);

      try {
        const streamUrl = await youtubeMusicService.resolveStreamUrl(track);
        playTrack({ ...track, streamUrl });
      } catch (err) {
        setError(
          `Could not load stream: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      } finally {
        setResolvingId(null);
      }

      return;
    }

    playTrack(track);
  }

  function openArtist(artist: ArtistResult) {
    navigate(artistRoute(artist), {
      state: {
        artist,
      },
    });
  }

  function openAlbum(album: AlbumResult) {
    navigate(albumRoute(album), {
      state: {
        album,
      },
    });
  }

  function renderArtistAvatar(
    artist: ArtistResult,
    sizeClass: string,
    iconSize = 34
  ) {
    return (
      <div
        className={`grid place-items-center overflow-hidden rounded-full bg-white/10 ${sizeClass}`}
      >
        {artist.imageUrl ? (
          <img
            src={artist.imageUrl}
            alt={artist.name}
            className="h-full w-full object-cover"
            onError={safeFallbackImage}
          />
        ) : (
          <Mic2 size={iconSize} />
        )}
      </div>
    );
  }

  function renderSongRow(track: Track) {
    const isActive = currentTrack?.id === track.id;
    const isResolving = resolvingId === track.id;

    const label = isResolving
      ? "Loading…"
      : isActive && isPlaying
      ? "Pause"
      : "Play";

    return (
      <button
        key={track.id}
        type="button"
        className={`grid w-full grid-cols-[58px_minmax(0,1fr)_minmax(120px,220px)_80px_auto] items-center gap-3.5 rounded-[20px] border-0 p-3 text-left text-white transition ${
          isActive ? "bg-white/10" : "bg-white/[0.045] hover:bg-white/10"
        }`}
        onClick={() => {
          if (!isResolving) handlePlay(track);
        }}
        disabled={isResolving}
      >
        <img
          src={track.coverUrl}
          alt={track.title}
          className="h-[58px] w-[58px] rounded-2xl object-cover"
          onError={safeFallbackImage}
        />

        <div className="grid min-w-0 gap-1">
          <strong className="truncate">{track.title}</strong>
          <span className="truncate text-white/50">{track.artist}</span>
        </div>

        <small className="truncate text-white/50">{track.album}</small>

        <small className="text-right text-white/40">{track.duration}</small>

        <b
          className={`rounded-full px-3 py-2 text-xs ${
            isResolving
              ? "bg-white/20 text-white/50"
              : "bg-white text-[#08080a]"
          }`}
        >
          {label}
        </b>
      </button>
    );
  }

  function renderAlbumCard(album: AlbumResult) {
    return (
      <button
        key={album.id}
        type="button"
        onClick={() => openAlbum(album)}
        className="grid gap-3 rounded-[22px] bg-white/[0.045] p-4 text-left text-white transition hover:bg-white/10"
      >
        <img
          src={album.coverUrl ?? "/fallback-cover.png"}
          alt={album.title}
          className="aspect-square w-full rounded-2xl object-cover"
          onError={safeFallbackImage}
        />

        <div className="grid gap-1">
          <strong className="truncate">{album.title}</strong>

          <span className="truncate text-sm text-white/45">
            {album.artist}
          </span>

          {album.firstReleaseDate && (
            <span className="truncate text-xs text-white/30">
              {album.firstReleaseDate.split("-")[0]}
            </span>
          )}
        </div>
      </button>
    );
  }

  return (
    <section className="grid gap-7">
      <div className="grid grid-cols-[auto_1fr] items-center gap-3 rounded-3xl border border-white/10 bg-white/[0.055] py-3 pl-5 pr-3 text-white/60">
        <Search size={20} />

        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder='Search songs, artists, albums… e.g. "Deftones"'
          className="min-w-0 border-0 bg-transparent text-white outline-none placeholder:text-white/35"
        />
      </div>

      {error && (
        <div className="rounded-[20px] border border-red-500/30 bg-red-500/10 px-5 py-4 text-sm text-red-400">
          <strong>Error:</strong> {error}
        </div>
      )}

      {!query.trim() && (
        <div className="grid min-h-[260px] place-items-center rounded-[28px] border border-white/10 bg-white/[0.045] p-7 text-center">
          <div>
            <h3 className="m-0 text-2xl font-black">Start searching</h3>
            <p className="mt-2 text-white/50">
              Find artists, albums, and songs from YouTube + MusicBrainz.
            </p>
          </div>
        </div>
      )}

      {query.trim() &&
        isSearching &&
        songs.length === 0 &&
        artists.length === 0 &&
        albums.length === 0 && (
          <div className="rounded-[28px] border border-white/10 bg-white/[0.045] p-7 text-white/50">
            Searching…
          </div>
        )}

      {mainArtist && (
        <div className="grid gap-3">
          <h3 className="m-0 text-xl font-black">Artist</h3>

          <button
            type="button"
            onClick={() => openArtist(mainArtist)}
            className="grid max-w-[480px] grid-cols-[72px_1fr] items-center gap-4 rounded-[24px] bg-white/[0.045] p-4 text-left text-white transition hover:bg-white/10"
          >
            {renderArtistAvatar(mainArtist, "h-[72px] w-[72px]", 30)}

            <div className="min-w-0">
              <strong className="block truncate text-xl">
                {mainArtist.name}
              </strong>

              <span className="mt-1 block truncate text-sm text-white/45">
                {mainArtist.disambiguation || mainArtist.type || "Artist"}
              </span>

              {mainArtist.country && (
                <span className="mt-1 block truncate text-xs text-white/30">
                  {mainArtist.country}
                </span>
              )}
            </div>
          </button>
        </div>
      )}

      {mainSongs.length > 0 && (
        <div className="grid gap-3">
          <h3 className="m-0 text-xl font-black">Songs</h3>

          <div className="grid gap-2.5">
            {mainSongs.map((track) => renderSongRow(track))}
          </div>
        </div>
      )}

      {mainAlbums.length > 0 && (
        <div className="grid gap-3">
          <h3 className="m-0 text-xl font-black">Albums</h3>

          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
            {mainAlbums.map((album) => renderAlbumCard(album))}
          </div>
        </div>
      )}

      {artists.length > 1 && (
        <div className="grid gap-3">
          <h3 className="m-0 text-xl font-black">More artists</h3>

          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
            {artists.slice(1, 9).map((artist) => (
              <button
                key={artist.id}
                type="button"
                onClick={() => openArtist(artist)}
                className="grid gap-3 rounded-[22px] bg-white/[0.045] p-4 text-left text-white transition hover:bg-white/10"
              >
                {renderArtistAvatar(artist, "h-[110px] w-[110px]", 34)}

                <div className="grid gap-1">
                  <strong className="truncate">{artist.name}</strong>

                  <span className="truncate text-sm text-white/45">
                    {artist.disambiguation || artist.type || "Artist"}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}