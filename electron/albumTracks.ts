type MusicBrainzArtistCredit = {
  name?: string;
  artist?: {
    id?: string;
    name?: string;
  };
};

type MusicBrainzReleaseListItem = {
  id: string;
  title?: string;
  status?: string;
  country?: string;
  date?: string;
  disambiguation?: string;
  media?: {
    "track-count"?: number;
  }[];
  "artist-credit"?: MusicBrainzArtistCredit[];
};

type MusicBrainzReleaseListResponse = {
  releases?: MusicBrainzReleaseListItem[];
};

type MusicBrainzReleaseLookupResponse = {
  id: string;
  title?: string;
  date?: string;
  country?: string;
  status?: string;
  "artist-credit"?: MusicBrainzArtistCredit[];
  media?: {
    position?: number;
    title?: string;
    format?: string;
    "track-count"?: number;
    tracks?: {
      id?: string;
      title?: string;
      number?: string;
      position?: number;
      length?: number;
      recording?: {
        id?: string;
        title?: string;
        length?: number;
      };
      "artist-credit"?: MusicBrainzArtistCredit[];
    }[];
  }[];
};

type CoverArtImage = {
  front?: boolean;
  image?: string;
  thumbnails?: {
    small?: string;
    large?: string;
    "250"?: string;
    "500"?: string;
    "1200"?: string;
  };
};

type CoverArtResponse = {
  images?: CoverArtImage[];
};

export type AlbumTrackItem = {
  id: string;
  title: string;
  artist: string;
  durationMs?: number;
  position: number;
  discNumber: number;
  trackNumber: string;
  recordingMbid?: string;
};

export type AlbumTracklistResult = {
  album: {
    id: string;
    releaseId?: string;
    title: string;
    artist: string;
    firstReleaseDate?: string;
    coverUrl?: string;
  };
  tracks: AlbumTrackItem[];
};

const albumTracklistCache = new Map<string, AlbumTracklistResult | null>();
const coverArtCache = new Map<string, string | undefined>();

function normalizeText(value?: string) {
  return (value ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getArtistCreditName(
  credits?: MusicBrainzArtistCredit[],
  fallbackArtistName = "Unknown Artist"
) {
  const artist = credits
    ?.map((credit) => credit.artist?.name ?? credit.name)
    .filter((name): name is string => Boolean(name))
    .join(", ");

  return artist || fallbackArtistName;
}

function getTotalTrackCount(release: MusicBrainzReleaseListItem) {
  return (
    release.media?.reduce((sum, medium) => {
      return sum + Number(medium["track-count"] ?? 0);
    }, 0) ?? 0
  );
}

function scoreReleaseForTracklist(release: MusicBrainzReleaseListItem) {
  let score = 0;

  if (release.status === "Official") score += 100;

  const country = release.country ?? "";

  if (country === "XW") score += 25;
  if (country === "US") score += 20;
  if (country === "GB") score += 15;
  if (country === "XE") score += 10;

  const totalTracks = getTotalTrackCount(release);

  if (totalTracks > 0) score += 40;
  if (totalTracks >= 6 && totalTracks <= 25) score += 30;
  if (totalTracks > 40) score -= 40;

  const title = normalizeText(release.title);
  const disambiguation = normalizeText(release.disambiguation);
  const combined = `${title} ${disambiguation}`;

  const badWords = [
    "deluxe",
    "expanded",
    "anniversary",
    "remaster",
    "remastered",
    "bonus",
    "commentary",
    "instrumental",
    "karaoke",
    "live",
    "clean",
    "edited",
  ];

  if (badWords.some((word) => combined.includes(word))) {
    score -= 60;
  }

  return score;
}

async function fetchCoverArtFromUrl(url: string): Promise<string | undefined> {
  if (coverArtCache.has(url)) {
    return coverArtCache.get(url);
  }

  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)",
      },
    });

    if (!response.ok) {
      coverArtCache.set(url, undefined);
      return undefined;
    }

    const data = (await response.json()) as CoverArtResponse;
    const images = data.images ?? [];
    const frontImage = images.find((image) => image.front) ?? images[0];

    if (!frontImage) {
      coverArtCache.set(url, undefined);
      return undefined;
    }

    const coverUrl =
      frontImage.thumbnails?.["500"] ??
      frontImage.thumbnails?.large ??
      frontImage.thumbnails?.["1200"] ??
      frontImage.thumbnails?.small ??
      frontImage.thumbnails?.["250"] ??
      frontImage.image;

    coverArtCache.set(url, coverUrl);

    return coverUrl;
  } catch {
    coverArtCache.set(url, undefined);
    return undefined;
  }
}

async function getCoverArtUrl(
  releaseGroupId?: string,
  releaseId?: string,
  fallbackCoverUrl?: string
) {
  if (fallbackCoverUrl && fallbackCoverUrl !== "/fallback-cover.png") {
    return fallbackCoverUrl;
  }

  if (releaseGroupId) {
    const cover = await fetchCoverArtFromUrl(
      `https://coverartarchive.org/release-group/${releaseGroupId}`
    );

    if (cover) return cover;
  }

  if (releaseId) {
    const cover = await fetchCoverArtFromUrl(
      `https://coverartarchive.org/release/${releaseId}`
    );

    if (cover) return cover;
  }

  return "/fallback-cover.png";
}

async function findBestOfficialRelease(releaseGroupId: string) {
  const url = new URL("https://musicbrainz.org/ws/2/release/");

  url.searchParams.set("release-group", releaseGroupId);
  url.searchParams.set("status", "official");
  url.searchParams.set("fmt", "json");
  url.searchParams.set("inc", "media+artist-credits");
  url.searchParams.set("limit", "100");

  const response = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)",
    },
  });

  if (!response.ok) {
    return null;
  }

  const data = (await response.json()) as MusicBrainzReleaseListResponse;
  const releases = data.releases ?? [];

  const officialReleases = releases.filter(
    (release) => release.status === "Official"
  );

  if (officialReleases.length === 0) {
    return null;
  }

  const sortedReleases = [...officialReleases].sort((a, b) => {
    const scoreA = scoreReleaseForTracklist(a);
    const scoreB = scoreReleaseForTracklist(b);

    if (scoreA !== scoreB) return scoreB - scoreA;

    const dateA = a.date ?? "9999";
    const dateB = b.date ?? "9999";

    return dateA.localeCompare(dateB);
  });

  return sortedReleases[0] ?? null;
}

async function lookupReleaseWithTracks(releaseId: string) {
  const url = new URL(`https://musicbrainz.org/ws/2/release/${releaseId}`);

  url.searchParams.set("fmt", "json");
  url.searchParams.set("inc", "recordings+artist-credits");

  const response = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)",
    },
  });

  if (!response.ok) {
    return null;
  }

  return (await response.json()) as MusicBrainzReleaseLookupResponse;
}

export async function getOfficialAlbumTracklist(args: {
  releaseGroupId: string;
  fallbackAlbumTitle?: string;
  fallbackArtistName?: string;
  fallbackCoverUrl?: string;
}): Promise<AlbumTracklistResult | null> {
  const releaseGroupId = args.releaseGroupId.trim();

  if (!releaseGroupId) {
    return null;
  }

  const cacheKey = [
    releaseGroupId,
    args.fallbackAlbumTitle ?? "",
    args.fallbackArtistName ?? "",
  ]
    .map(normalizeText)
    .join("::");

  if (albumTracklistCache.has(cacheKey)) {
    return albumTracklistCache.get(cacheKey) ?? null;
  }

  try {
    const bestRelease = await findBestOfficialRelease(releaseGroupId);

    if (!bestRelease) {
      albumTracklistCache.set(cacheKey, null);
      return null;
    }

    const release = await lookupReleaseWithTracks(bestRelease.id);

    if (!release) {
      albumTracklistCache.set(cacheKey, null);
      return null;
    }

    const albumTitle =
      release.title ??
      bestRelease.title ??
      args.fallbackAlbumTitle ??
      "Unknown Album";

    const albumArtist = getArtistCreditName(
      release["artist-credit"] ?? bestRelease["artist-credit"],
      args.fallbackArtistName ?? "Unknown Artist"
    );

    const coverUrl = await getCoverArtUrl(
      releaseGroupId,
      release.id,
      args.fallbackCoverUrl
    );

    const tracks: AlbumTrackItem[] = [];

    for (const medium of release.media ?? []) {
      const discNumber = medium.position ?? 1;

      for (const track of medium.tracks ?? []) {
        const trackTitle = track.title ?? track.recording?.title;

        if (!trackTitle) continue;

        const position = track.position ?? tracks.length + 1;
        const durationMs = track.length ?? track.recording?.length;

        tracks.push({
          id:
            track.recording?.id ??
            track.id ??
            `${release.id}-${discNumber}-${position}`,
          title: trackTitle,
          artist: getArtistCreditName(track["artist-credit"], albumArtist),
          durationMs,
          position,
          discNumber,
          trackNumber: track.number ?? String(position),
          recordingMbid: track.recording?.id,
        });
      }
    }

    const result: AlbumTracklistResult = {
      album: {
        id: releaseGroupId,
        releaseId: release.id,
        title: albumTitle,
        artist: albumArtist,
        firstReleaseDate: release.date ?? bestRelease.date,
        coverUrl,
      },
      tracks,
    };

    albumTracklistCache.set(cacheKey, result);

    return result;
  } catch {
    albumTracklistCache.set(cacheKey, null);
    return null;
  }
}