import type { Track } from "../../types/music";

type MusicBrainzArtistCredit = {
  name: string;
  artist?: {
    id?: string;
    name?: string;
  };
};

type MusicBrainzReleaseGroup = {
  id?: string;
  title?: string;
  "primary-type"?: string;
};

type MusicBrainzRelease = {
  id?: string;
  title?: string;
  date?: string;
  "release-group"?: MusicBrainzReleaseGroup;
};

type MusicBrainzRecording = {
  id: string;
  title: string;
  length?: number;
  score?: number;
  "artist-credit"?: MusicBrainzArtistCredit[];
  releases?: MusicBrainzRelease[];
};

type MusicBrainzSearchResponse = {
  recordings?: MusicBrainzRecording[];
};

const MB_BASE_URL = "https://musicbrainz.org/ws/2";
const COVER_ART_BASE_URL = "https://coverartarchive.org";

function formatDurationMs(ms?: number): string {
  if (!ms) return "?:??";

  const totalSeconds = Math.floor(ms / 1000);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;

  return `${m}:${s.toString().padStart(2, "0")}`;
}

function getArtist(recording: MusicBrainzRecording): string {
  const credits = recording["artist-credit"] ?? [];

  if (credits.length === 0) return "Unknown Artist";

  return credits
    .map((credit) => credit.artist?.name ?? credit.name)
    .filter(Boolean)
    .join(", ");
}

function getBestRelease(recording: MusicBrainzRecording): MusicBrainzRelease | undefined {
  const releases = recording.releases ?? [];

  const albumRelease = releases.find(
    (release) => release["release-group"]?.["primary-type"] === "Album"
  );

  return albumRelease ?? releases[0];
}

function getCoverUrl(release?: MusicBrainzRelease): string {
  const releaseGroupId = release?.["release-group"]?.id;

  if (releaseGroupId) {
    return `${COVER_ART_BASE_URL}/release-group/${releaseGroupId}/front-500`;
  }

  if (release?.id) {
    return `${COVER_ART_BASE_URL}/release/${release.id}/front-500`;
  }

  return "https://picsum.photos/seed/music/500/500";
}

function buildMusicBrainzQuery(query: string): string {
  return query
    .trim()
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .replace(/\s+/g, " ");
}

export const musicBrainzMetadataProvider = {
  id: "musicbrainz",
  name: "MusicBrainz",

  async search(query: string): Promise<Track[]> {
    const cleanQuery = buildMusicBrainzQuery(query);

    if (!cleanQuery) return [];

    const params = new URLSearchParams({
      query: cleanQuery,
      fmt: "json",
      limit: "15",
      inc: "artist-credits+releases+release-groups",
    });

    const response = await fetch(`${MB_BASE_URL}/recording?${params.toString()}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "LerifyReborn/0.1.0 (https://github.com/your-name/lerify-reborn)",
      },
    });

    if (!response.ok) {
      throw new Error(`MusicBrainz search failed: ${response.status}`);
    }

    const data = (await response.json()) as MusicBrainzSearchResponse;
    const recordings = data.recordings ?? [];

    return recordings.map((recording): Track => {
      const release = getBestRelease(recording);
      const artist = getArtist(recording);
      const album = release?.title ?? "Unknown Album";

      return {
        id: `mb-${recording.id}`,
        title: recording.title,
        artist,
        album,
        coverUrl: getCoverUrl(release),
        streamUrl: `yt-search:${artist} - ${recording.title}`,
        duration: formatDurationMs(recording.length),
        source: "MusicBrainz",
      };
    });
  },

  async getAllTracks(): Promise<Track[]> {
    return [];
  },
};