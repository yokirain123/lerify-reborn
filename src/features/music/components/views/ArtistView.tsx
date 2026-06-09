import { ArrowLeft, Mic2, Search } from "lucide-react";
import { useEffect, useState } from "react";
import type { SyntheticEvent } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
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

type LocationState = {
  artist?: ArtistResult;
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

function albumRoute(album: AlbumResult) {
  return `/album/${album.id}/${encodeURIComponent(album.title)}`;
}

export function ArtistView() {
  const navigate = useNavigate();
  const params = useParams();
  const location = useLocation();

  const state = location.state as LocationState | null;

  const artistId = params.artistId ?? state?.artist?.id ?? "";
  const artistName = decodeURIComponent(
    params.artistName ?? state?.artist?.name ?? ""
  );

  const [artist, setArtist] = useState<ArtistResult | null>(
    state?.artist ?? null
  );
  const [songs, setSongs] = useState<Track[]>([]);
  const [albums, setAlbums] = useState<AlbumResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const playTrack = usePlayerStore((state) => state.playTrack);
  const togglePlay = usePlayerStore((state) => state.togglePlay);
  const setQueue = usePlayerStore((state) => state.setQueue);

  async function loadArtistProfile() {
    if (!artistName.trim()) {
      setError("Artist name is missing.");
      setIsLoading(false);
      return;
    }

    if (!window.ytBridge?.searchCatalog) {
      setError("Search bridge is not available. Restart Electron.");
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = (await window.ytBridge.searchCatalog(
        artistName
      )) as CatalogResponse;

      if (!response.ok) {
        throw new Error(response.error ?? "Could not load artist profile.");
      }

      const result = response.results;

      const safeSongs = Array.isArray(result?.songs) ? result.songs : [];
      const safeArtists = Array.isArray(result?.artists) ? result.artists : [];
      const safeAlbums = Array.isArray(result?.albums) ? result.albums : [];

      const mappedSongs = safeSongs.map(ytEntryToTrack);

      const matchingArtist =
        safeArtists.find((item) => item.id === artistId) ??
        safeArtists.find(
          (item) => item.name.toLowerCase() === artistName.toLowerCase()
        ) ??
        state?.artist ??
        null;

      setArtist(matchingArtist);
      setSongs(mappedSongs);
      setAlbums(safeAlbums);
      setQueue(mappedSongs);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadArtistProfile();
  }, [artistId, artistName]);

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

  function openAlbum(album: AlbumResult) {
    navigate(albumRoute(album), {
      state: {
        album,
        artist,
      },
    });
  }

  function renderArtistAvatar(
    currentArtist: ArtistResult | null,
    sizeClass: string,
    iconSize = 54
  ) {
    return (
      <div
        className={`grid place-items-center overflow-hidden rounded-full bg-white/10 ${sizeClass}`}
      >
        {currentArtist?.imageUrl ? (
          <img
            src={currentArtist.imageUrl}
            alt={currentArtist.name}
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

  const displayName = artist?.name ?? artistName;
  const profileSongs = songs.slice(0, 10);
  const profileAlbums = albums.slice(0, 12);

  return (
    <section className="grid gap-7">
      <div className="grid grid-cols-[auto_1fr] items-center gap-3 rounded-3xl border border-white/10 bg-white/[0.055] py-3 pl-5 pr-3 text-white/60">
        <Search size={20} />

        <input
          value={displayName}
          readOnly
          className="min-w-0 border-0 bg-transparent text-white outline-none placeholder:text-white/35"
        />
      </div>

      <button
        type="button"
        onClick={() => navigate("/search")}
        className="flex w-fit items-center gap-2 rounded-2xl bg-white/[0.06] px-4 py-2 text-sm font-bold text-white/70 transition hover:bg-white/10 hover:text-white"
      >
        <ArrowLeft size={16} />
        Back to search
      </button>

      {error && (
        <div className="rounded-[20px] border border-red-500/30 bg-red-500/10 px-5 py-4 text-sm text-red-400">
          <strong>Error:</strong> {error}
        </div>
      )}

      {isLoading && (
        <div className="rounded-[28px] border border-white/10 bg-white/[0.045] p-7 text-white/50">
          Loading artist profile…
        </div>
      )}

      {!isLoading && (
        <>
          <div className="relative overflow-hidden rounded-[34px] border border-white/10 bg-white/[0.05] p-7">
            {artist?.imageUrl && (
              <img
                src={artist.imageUrl}
                alt=""
                className="absolute inset-0 h-full w-full scale-110 object-cover opacity-15 blur-2xl"
                onError={safeFallbackImage}
              />
            )}

            <div className="relative z-10 flex items-end gap-6">
              {renderArtistAvatar(artist, "h-[150px] w-[150px]", 54)}

              <div className="min-w-0 pb-2">
                <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.18em] text-white/45">
                  Artist
                </p>

                <h1 className="m-0 truncate text-[clamp(42px,7vw,92px)] font-black leading-[0.9] tracking-[-0.08em]">
                  {displayName}
                </h1>

                <div className="mt-4 flex flex-wrap gap-2 text-sm text-white/50">
                  {artist?.type && (
                    <span className="rounded-full bg-white/10 px-3 py-1">
                      {artist.type}
                    </span>
                  )}

                  {artist?.country && (
                    <span className="rounded-full bg-white/10 px-3 py-1">
                      {artist.country}
                    </span>
                  )}

                  {artist?.disambiguation && (
                    <span className="rounded-full bg-white/10 px-3 py-1">
                      {artist.disambiguation}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {profileSongs.length > 0 && (
            <div className="grid gap-3">
              <h3 className="m-0 text-xl font-black">Popular songs</h3>

              <div className="grid gap-2.5">
                {profileSongs.map((track) => renderSongRow(track))}
              </div>
            </div>
          )}

          {profileAlbums.length > 0 && (
            <div className="grid gap-3">
              <h3 className="m-0 text-xl font-black">Albums</h3>

              <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
                {profileAlbums.map((album) => renderAlbumCard(album))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}