import { ArrowLeft, Disc3, Search } from "lucide-react";
import { useEffect, useState } from "react";
import type { SyntheticEvent } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import { youtubeMusicService } from "../../services";
import { usePlayerStore } from "../../store/usePlayerStore";
import type { Track } from "../../types/music";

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

type OfficialAlbumTrack = {
  id: string;
  title: string;
  artist: string;
  durationMs?: number;
  position: number;
  discNumber: number;
  trackNumber: string;
  recordingMbid?: string;
};

type AlbumTracklistResult = {
  album: {
    id: string;
    releaseId?: string;
    title: string;
    artist: string;
    firstReleaseDate?: string;
    coverUrl?: string;
  };
  tracks: OfficialAlbumTrack[];
};

type AlbumTracksResponse = {
  ok: boolean;
  result?: AlbumTracklistResult;
  error?: string;
};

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

type SearchResponse = {
  ok: boolean;
  results?: YtDlpEntry[];
  error?: string;
};

type LocationState = {
  album?: AlbumResult;
  artist?: ArtistResult | null;
};

function formatDurationFromMs(ms?: number): string {
  if (!ms || !Number.isFinite(ms)) return "?:??";

  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function formatDurationFromSeconds(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds)) return "?:??";

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);

  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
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

function ytEntryToPlayableTrack(
  entry: YtDlpEntry,
  fallbackTrack: Track
): Track {
  return {
    ...fallbackTrack,
    id: `yt-${entry.id}`,
    title: fallbackTrack.title,
    artist:
      entry.cleanArtist ??
      fallbackTrack.artist ??
      entry.uploader ??
      entry.channel ??
      "Unknown Artist",
    coverUrl: fallbackTrack.coverUrl || fallbackThumbnail(entry),
    streamUrl: `yt-dlp:${entry.id}`,
    duration:
      fallbackTrack.duration !== "?:??"
        ? fallbackTrack.duration
        : formatDurationFromSeconds(entry.duration),
    source: "YouTube + MusicBrainz Tracklist",
  };
}

function safeFallbackImage(event: SyntheticEvent<HTMLImageElement>) {
  event.currentTarget.onerror = null;
  event.currentTarget.src = "/fallback-cover.png";
}

function officialTrackToTrack(
  track: OfficialAlbumTrack,
  album: AlbumTracklistResult["album"]
): Track {
  const query = `${track.artist} ${track.title} official audio topic`;

  return {
    id: `mb-track-${track.id}-${track.discNumber}-${track.position}`,
    title: track.title,
    artist: track.artist,
    album: album.firstReleaseDate
      ? `${album.title} • ${album.firstReleaseDate.split("-")[0]}`
      : album.title,
    coverUrl: album.coverUrl ?? "/fallback-cover.png",
    streamUrl: `yt-search:${query}`,
    duration: formatDurationFromMs(track.durationMs),
    source: "MusicBrainz Official Tracklist",
  };
}

function artistRoute(artist: ArtistResult) {
  return `/artist/${artist.id}/${encodeURIComponent(artist.name)}`;
}

export function AlbumView() {
  const navigate = useNavigate();
  const params = useParams();
  const location = useLocation();

  const state = location.state as LocationState | null;

  const albumId = params.albumId ?? state?.album?.id ?? "";
  const albumTitle = decodeURIComponent(
    params.albumTitle ?? state?.album?.title ?? ""
  );

  const [album, setAlbum] = useState<AlbumTracklistResult["album"] | null>(
    state?.album
      ? {
          id: state.album.id,
          title: state.album.title,
          artist: state.album.artist,
          firstReleaseDate: state.album.firstReleaseDate,
          coverUrl: state.album.coverUrl,
        }
      : null
  );

  const [artist] = useState<ArtistResult | null>(
    state?.artist ?? null
  );

  const [tracks, setTracks] = useState<Track[]>([]);
  const [officialTracks, setOfficialTracks] = useState<OfficialAlbumTrack[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const playTrack = usePlayerStore((state) => state.playTrack);
  const togglePlay = usePlayerStore((state) => state.togglePlay);
  const setQueue = usePlayerStore((state) => state.setQueue);

  async function loadOfficialAlbumTracklist() {
    if (!albumId.trim()) {
      setError("Album ID is missing.");
      setIsLoading(false);
      return;
    }

    if (!window.ytBridge?.albumTracks) {
      setError("Album tracklist bridge is not available. Restart Electron.");
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = (await window.ytBridge.albumTracks({
        releaseGroupId: albumId,
        fallbackAlbumTitle: state?.album?.title ?? albumTitle,
        fallbackArtistName: state?.album?.artist ?? state?.artist?.name,
        fallbackCoverUrl: state?.album?.coverUrl,
      })) as AlbumTracksResponse;

      if (!response.ok || !response.result) {
        throw new Error(response.error ?? "Official album tracklist was not found.");
      }

      const officialAlbum = response.result.album;
      const officialTracklist = response.result.tracks;

      const mappedTracks = officialTracklist.map((track) =>
        officialTrackToTrack(track, officialAlbum)
      );

      setAlbum(officialAlbum);
      setOfficialTracks(officialTracklist);
      setTracks(mappedTracks);
      setQueue(mappedTracks);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadOfficialAlbumTracklist();
  }, [albumId, albumTitle]);

  async function resolveTrackFromYouTube(track: Track) {
    if (!track.streamUrl.startsWith("yt-search:")) {
      return track;
    }

    if (!window.ytBridge?.search) {
      throw new Error("YouTube search bridge is not available.");
    }

    const query = track.streamUrl.replace("yt-search:", "").trim();

    const response = (await window.ytBridge.search(query, 1)) as SearchResponse;

    if (!response.ok) {
      throw new Error(response.error ?? "Could not find this track on YouTube.");
    }

    const result = response.results?.[0];

    if (!result?.id) {
      throw new Error("No playable YouTube result found for this track.");
    }

    return ytEntryToPlayableTrack(result, track);
  }

  async function handlePlay(track: Track) {
    if (currentTrack?.id === track.id) {
      togglePlay();
      return;
    }

    setResolvingId(track.id);

    try {
      const playableTrack = await resolveTrackFromYouTube(track);

      if (playableTrack.streamUrl.startsWith("yt-dlp:")) {
        const streamUrl = await youtubeMusicService.resolveStreamUrl(playableTrack);
        playTrack({ ...playableTrack, streamUrl });
        return;
      }

      playTrack(playableTrack);
    } catch (err) {
      setError(
        `Could not load stream: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    } finally {
      setResolvingId(null);
    }
  }

  function openArtist() {
    if (!artist) return;

    navigate(artistRoute(artist), {
      state: {
        artist,
      },
    });
  }

  function renderSongRow(track: Track, index: number) {
    const isActive = currentTrack?.id === track.id;
    const isResolving = resolvingId === track.id;
    const officialTrack = officialTracks[index];

    const label = isResolving
      ? "Loading…"
      : isActive && isPlaying
      ? "Pause"
      : "Play";

    return (
      <button
        key={track.id}
        type="button"
        className={`grid w-full grid-cols-[44px_minmax(0,1fr)_90px_auto] items-center gap-3.5 rounded-[20px] border-0 p-3 text-left text-white transition ${
          isActive ? "bg-white/10" : "bg-white/[0.045] hover:bg-white/10"
        }`}
        onClick={() => {
          if (!isResolving) handlePlay(track);
        }}
        disabled={isResolving}
      >
        <span className="text-center text-sm text-white/35">
          {officialTrack?.trackNumber ?? index + 1}
        </span>

        <div className="grid min-w-0 gap-1">
          <strong className="truncate">{track.title}</strong>
          <span className="truncate text-white/50">{track.artist}</span>
        </div>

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

  const displayAlbumTitle = album?.title ?? albumTitle;
  const displayArtistName = album?.artist ?? artist?.name ?? "Unknown Artist";
  const displayYear = album?.firstReleaseDate?.split("-")[0];
  const displayCover = album?.coverUrl ?? "/fallback-cover.png";

  return (
    <section className="grid gap-7">
      <div className="grid grid-cols-[auto_1fr] items-center gap-3 rounded-3xl border border-white/10 bg-white/[0.055] py-3 pl-5 pr-3 text-white/60">
        <Search size={20} />

        <input
          value={`${displayArtistName} — ${displayAlbumTitle}`}
          readOnly
          className="min-w-0 border-0 bg-transparent text-white outline-none placeholder:text-white/35"
        />
      </div>

      <button
        type="button"
        onClick={() => navigate(-1)}
        className="flex w-fit items-center gap-2 rounded-2xl bg-white/[0.06] px-4 py-2 text-sm font-bold text-white/70 transition hover:bg-white/10 hover:text-white"
      >
        <ArrowLeft size={16} />
        Back
      </button>

      {error && (
        <div className="rounded-[20px] border border-red-500/30 bg-red-500/10 px-5 py-4 text-sm text-red-400">
          <strong>Error:</strong> {error}
        </div>
      )}

      {isLoading && (
        <div className="rounded-[28px] border border-white/10 bg-white/[0.045] p-7 text-white/50">
          Loading official album tracklist…
        </div>
      )}

      {!isLoading && (
        <>
          <div className="relative overflow-hidden rounded-[34px] border border-white/10 bg-white/[0.05] p-7">
            <img
              src={displayCover}
              alt=""
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-15 blur-2xl"
              onError={safeFallbackImage}
            />

            <div className="relative z-10 grid grid-cols-[180px_minmax(0,1fr)] items-end gap-6">
              <div className="grid aspect-square place-items-center overflow-hidden rounded-[28px] bg-white/10 shadow-2xl">
                {displayCover ? (
                  <img
                    src={displayCover}
                    alt={displayAlbumTitle}
                    className="h-full w-full object-cover"
                    onError={safeFallbackImage}
                  />
                ) : (
                  <Disc3 size={62} />
                )}
              </div>

              <div className="min-w-0 pb-2">
                <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.18em] text-white/45">
                  Album
                </p>

                <h1 className="m-0 truncate text-[clamp(38px,6vw,82px)] font-black leading-[0.9] tracking-[-0.08em]">
                  {displayAlbumTitle}
                </h1>

                <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-white/50">
                  {artist ? (
                    <button
                      type="button"
                      onClick={openArtist}
                      className="rounded-full bg-white/10 px-3 py-1 text-white/70 transition hover:bg-white/15 hover:text-white"
                    >
                      {displayArtistName}
                    </button>
                  ) : (
                    <span className="rounded-full bg-white/10 px-3 py-1">
                      {displayArtistName}
                    </span>
                  )}

                  {displayYear && (
                    <span className="rounded-full bg-white/10 px-3 py-1">
                      {displayYear}
                    </span>
                  )}

                  <span className="rounded-full bg-white/10 px-3 py-1">
                    {tracks.length} tracks
                  </span>

                  <span className="rounded-full bg-white/10 px-3 py-1">
                    Official tracklist
                  </span>
                </div>
              </div>
            </div>
          </div>

          {tracks.length > 0 ? (
            <div className="grid gap-3">
              <h3 className="m-0 text-xl font-black">Tracks</h3>

              <div className="grid gap-2.5">
                {tracks.map((track, index) => renderSongRow(track, index))}
              </div>
            </div>
          ) : (
            <div className="rounded-[28px] border border-white/10 bg-white/[0.045] p-7 text-white/50">
              No official tracks found for this album.
            </div>
          )}
        </>
      )}
    </section>
  );
}