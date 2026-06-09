import { app, BrowserWindow, Menu, ipcMain } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getOfficialAlbumTracklist } from "./albumTracks.js";

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow: BrowserWindow | null = null;

// ── Cache ────────────────────────────────────────────────────────────────────

const coverArtCache = new Map<string, string | undefined>();
const artistImageCache = new Map<string, string | undefined>();
const artistSearchCache = new Map<string, MusicBrainzArtistSearchItem[]>();
const albumSearchCache = new Map<string, MusicBrainzReleaseGroupSearchItem[]>();
const listenBrainzCache = new Map<string, MusicMetadata | null>();
const musicBrainzRecordingCache = new Map<string, MusicMetadata | null>();

// ── Types ────────────────────────────────────────────────────────────────────

type YtDlpEntry = {
  id: string;
  title?: string;
  uploader?: string;
  channel?: string;
  duration?: number;
  thumbnail?: string;
  thumbnails?: { url: string }[];
};

type MusicBrainzArtistCredit = {
  name?: string;
  artist?: {
    id?: string;
    name?: string;
  };
};

type MusicBrainzRelation = {
  type?: string;
  url?: {
    resource?: string;
  };
};

type MusicBrainzArtistDetailResponse = {
  relations?: MusicBrainzRelation[];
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
  id?: string;
  title?: string;
  "artist-credit"?: MusicBrainzArtistCredit[];
  releases?: MusicBrainzRelease[];
};

type MusicBrainzSearchResponse = {
  recordings?: MusicBrainzRecording[];
};

type MusicMetadata = {
  recordingMbid?: string;
  releaseMbid?: string;
  releaseGroupMbid?: string;
  artistName?: string;
  recordingName?: string;
  releaseName?: string;
  year?: string;
};

type EnrichedYtEntry = YtDlpEntry & {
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

type MusicBrainzArtistSearchItem = {
  id: string;
  name: string;
  type?: string;
  country?: string;
  disambiguation?: string;
  score?: number;
  imageUrl?: string;
};

type MusicBrainzArtistSearchResponse = {
  artists?: {
    id: string;
    name: string;
    type?: string;
    country?: string;
    disambiguation?: string;
    score?: number;
  }[];
};

type MusicBrainzReleaseGroupSearchItem = {
  id: string;
  title: string;
  artist: string;
  type?: string;
  firstReleaseDate?: string;
  coverUrl?: string;
  score?: number;
};

type MusicBrainzReleaseGroupSearchResponse = {
  "release-groups"?: {
    id: string;
    title: string;
    "primary-type"?: string;
    "secondary-types"?: string[];
    "first-release-date"?: string;
    disambiguation?: string;
    score?: number;
    "artist-credit"?: MusicBrainzArtistCredit[];
  }[];
};

type CatalogSearchResponse = {
  songs: EnrichedYtEntry[];
  artists: MusicBrainzArtistSearchItem[];
  albums: MusicBrainzReleaseGroupSearchItem[];
};

type WikidataEntityResponse = {
  entities?: Record<
    string,
    {
      claims?: {
        P18?: {
          mainsnak?: {
            datavalue?: {
              value?: string;
            };
          };
        }[];
      };
    }
  >;
};

// ── General helpers ──────────────────────────────────────────────────────────

function normalizeText(value?: string) {
  return (value ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cacheKey(...parts: string[]) {
  return parts.map((part) => normalizeText(part)).join("::");
}

// ── Metadata helpers ─────────────────────────────────────────────────────────

function cleanYouTubeTitle(rawTitle: string, rawUploader?: string) {
  let title = rawTitle;
  let artist = rawUploader ?? "";

  artist = artist
    .replace(/\s*-\s*Topic$/i, "")
    .replace(/\s*VEVO$/i, "")
    .replace(/\s*Official$/i, "")
    .replace(/\s*Records$/i, "")
    .replace(/\s*Music$/i, "")
    .trim();

  title = title
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\([^)]*\)/g, (match) => {
      const lower = match.toLowerCase();

      const junkWords = [
        "official",
        "audio",
        "video",
        "lyrics",
        "lyric",
        "visualizer",
        "hd",
        "4k",
        "remaster",
        "remastered",
        "provided to youtube",
      ];

      return junkWords.some((word) => lower.includes(word)) ? " " : match;
    })
    .replace(/\bOfficial Music Video\b/gi, " ")
    .replace(/\bOfficial Video\b/gi, " ")
    .replace(/\bOfficial Audio\b/gi, " ")
    .replace(/\bOfficial Lyric Video\b/gi, " ")
    .replace(/\bLyric Video\b/gi, " ")
    .replace(/\bLyrics\b/gi, " ")
    .replace(/\bVisualizer\b/gi, " ")
    .replace(/\bAudio Only\b/gi, " ")
    .replace(/\bHD\b/gi, " ")
    .replace(/\b4K\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (title.includes(" - ")) {
    const [possibleArtist, ...rest] = title.split(" - ");

    if (possibleArtist && rest.length > 0) {
      artist = possibleArtist.trim();
      title = rest.join(" - ").trim();
    }
  }

  title = title
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  return {
    title: title || rawTitle,
    artist: artist || "Unknown Artist",
  };
}

async function lookupListenBrainzMetadata(
  artist: string,
  recording: string
): Promise<MusicMetadata | null> {
  const key = cacheKey("listenbrainz", artist, recording);

  if (listenBrainzCache.has(key)) {
    return listenBrainzCache.get(key) ?? null;
  }

  try {
    const url = new URL("https://api.listenbrainz.org/1/metadata/lookup/");
    url.searchParams.set("artist_name", artist);
    url.searchParams.set("recording_name", recording);

    const response = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      listenBrainzCache.set(key, null);
      return null;
    }

    const data = await response.json();

    const metadata: MusicMetadata = {
      recordingMbid: data.recording_mbid as string | undefined,
      releaseMbid: data.release_mbid as string | undefined,
      releaseGroupMbid: data.release_group_mbid as string | undefined,
      artistName: data.artist_name as string | undefined,
      recordingName: data.recording_name as string | undefined,
      releaseName: data.release_name as string | undefined,
      year: data.release_year ? String(data.release_year) : undefined,
    };

    listenBrainzCache.set(key, metadata);

    return metadata;
  } catch {
    listenBrainzCache.set(key, null);
    return null;
  }
}

async function lookupMusicBrainzMetadata(
  artist: string,
  recording: string
): Promise<MusicMetadata | null> {
  const key = cacheKey("musicbrainz-recording", artist, recording);

  if (musicBrainzRecordingCache.has(key)) {
    return musicBrainzRecordingCache.get(key) ?? null;
  }

  try {
    const query = `recording:"${recording}" AND artist:"${artist}"`;

    const url = new URL("https://musicbrainz.org/ws/2/recording/");
    url.searchParams.set("query", query);
    url.searchParams.set("fmt", "json");
    url.searchParams.set("limit", "1");
    url.searchParams.set("inc", "artist-credits+releases+release-groups");

    const response = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)",
      },
    });

    if (!response.ok) {
      musicBrainzRecordingCache.set(key, null);
      return null;
    }

    const data = (await response.json()) as MusicBrainzSearchResponse;
    const recordingResult = data.recordings?.[0];

    if (!recordingResult) {
      musicBrainzRecordingCache.set(key, null);
      return null;
    }

    const release = recordingResult.releases?.[0];

    const artistName =
      recordingResult["artist-credit"]
        ?.map((credit) => credit.artist?.name ?? credit.name)
        .filter((name): name is string => Boolean(name))
        .join(", ") ?? artist;

    const metadata: MusicMetadata = {
      recordingMbid: recordingResult.id,
      releaseMbid: release?.id,
      releaseGroupMbid: release?.["release-group"]?.id,
      artistName,
      recordingName: recordingResult.title,
      releaseName: release?.title,
      year: release?.date?.split("-")[0],
    };

    musicBrainzRecordingCache.set(key, metadata);

    return metadata;
  } catch {
    musicBrainzRecordingCache.set(key, null);
    return null;
  }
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
  releaseGroupMbid?: string,
  releaseMbid?: string
): Promise<string | undefined> {
  if (releaseGroupMbid) {
    const releaseGroupCover = await fetchCoverArtFromUrl(
      `https://coverartarchive.org/release-group/${releaseGroupMbid}`
    );

    if (releaseGroupCover) {
      return releaseGroupCover;
    }
  }

  if (releaseMbid) {
    const releaseCover = await fetchCoverArtFromUrl(
      `https://coverartarchive.org/release/${releaseMbid}`
    );

    if (releaseCover) {
      return releaseCover;
    }
  }

  return undefined;
}

async function enrichYouTubeResult(entry: YtDlpEntry): Promise<EnrichedYtEntry> {
  const cleaned = cleanYouTubeTitle(
    entry.title ?? entry.id,
    entry.uploader ?? entry.channel
  );

  let metadata = await lookupListenBrainzMetadata(cleaned.artist, cleaned.title);
  let metadataSource: EnrichedYtEntry["metadataSource"] = "listenbrainz";

  if (!metadata?.recordingMbid) {
    metadata = await lookupMusicBrainzMetadata(cleaned.artist, cleaned.title);
    metadataSource = "musicbrainz";
  }

  if (!metadata?.recordingMbid) {
    return {
      ...entry,
      cleanTitle: cleaned.title,
      cleanArtist: cleaned.artist,
      album: "YouTube",
      coverUrl:
        entry.thumbnail ??
        entry.thumbnails?.[0]?.url ??
        `https://i.ytimg.com/vi/${entry.id}/mqdefault.jpg`,
      metadataSource: "youtube",
    };
  }

  const coverUrl =
    (await getCoverArtUrl(metadata.releaseGroupMbid, metadata.releaseMbid)) ??
    entry.thumbnail ??
    entry.thumbnails?.[0]?.url ??
    `https://i.ytimg.com/vi/${entry.id}/mqdefault.jpg`;

  return {
    ...entry,
    cleanTitle: metadata.recordingName ?? cleaned.title,
    cleanArtist: metadata.artistName ?? cleaned.artist,
    mbid: metadata.recordingMbid,
    releaseMbid: metadata.releaseMbid,
    releaseGroupMbid: metadata.releaseGroupMbid,
    album: metadata.releaseName ?? "Unknown Album",
    year: metadata.year,
    coverUrl,
    metadataSource,
  };
}

// ── Artist images ────────────────────────────────────────────────────────────

function extractWikidataIdFromUrl(resource?: string) {
  if (!resource) return undefined;

  const match = resource.match(/wikidata\.org\/wiki\/(Q\d+)/i);

  return match?.[1];
}

function wikimediaCommonsFileUrl(fileName: string) {
  const cleanFileName = fileName.replace(/^File:/i, "").trim();
  const encodedFileName = encodeURIComponent(cleanFileName).replace(/%20/g, "_");

  return `https://commons.wikimedia.org/wiki/Special:Redirect/file/${encodedFileName}`;
}

async function getWikidataImageUrl(wikidataId: string) {
  const key = cacheKey("wikidata-image", wikidataId);

  if (artistImageCache.has(key)) {
    return artistImageCache.get(key);
  }

  try {
    const url = new URL("https://www.wikidata.org/w/api.php");
    url.searchParams.set("action", "wbgetentities");
    url.searchParams.set("ids", wikidataId);
    url.searchParams.set("props", "claims");
    url.searchParams.set("format", "json");
    url.searchParams.set("origin", "*");

    const response = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)",
      },
    });

    if (!response.ok) {
      artistImageCache.set(key, undefined);
      return undefined;
    }

    const data = (await response.json()) as WikidataEntityResponse;
    const entity = data.entities?.[wikidataId];
    const fileName = entity?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;

    if (!fileName) {
      artistImageCache.set(key, undefined);
      return undefined;
    }

    const imageUrl = wikimediaCommonsFileUrl(fileName);

    artistImageCache.set(key, imageUrl);

    return imageUrl;
  } catch {
    artistImageCache.set(key, undefined);
    return undefined;
  }
}

async function getArtistImageUrlFromMusicBrainz(artistId: string) {
  const key = cacheKey("artist-image", artistId);

  if (artistImageCache.has(key)) {
    return artistImageCache.get(key);
  }

  try {
    const url = new URL(`https://musicbrainz.org/ws/2/artist/${artistId}`);
    url.searchParams.set("fmt", "json");
    url.searchParams.set("inc", "url-rels");

    const response = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)",
      },
    });

    if (!response.ok) {
      artistImageCache.set(key, undefined);
      return undefined;
    }

    const data = (await response.json()) as MusicBrainzArtistDetailResponse;
    const relations = data.relations ?? [];

    const wikidataRelation = relations.find((relation) => {
      const resource = relation.url?.resource ?? "";
      return resource.includes("wikidata.org/wiki/Q");
    });

    const wikidataId = extractWikidataIdFromUrl(wikidataRelation?.url?.resource);

    if (!wikidataId) {
      artistImageCache.set(key, undefined);
      return undefined;
    }

    const imageUrl = await getWikidataImageUrl(wikidataId);

    artistImageCache.set(key, imageUrl);

    return imageUrl;
  } catch {
    artistImageCache.set(key, undefined);
    return undefined;
  }
}

// ── Scoring helpers ──────────────────────────────────────────────────────────

function normalizeForScore(value?: string) {
  return normalizeText(value);
}

function isBadUpload(title: string) {
  const badWords = [
    "reaction",
    "cover",
    "karaoke",
    "instrumental",
    "sped up",
    "speed up",
    "slowed",
    "reverb",
    "nightcore",
    "bass boosted",
    "8d audio",
    "edit",
    "remix",
    "live",
    "concert",
    "tutorial",
    "how to play",
  ];

  return badWords.some((word) => title.includes(word));
}

function scoreYouTubeEntry(entry: YtDlpEntry, originalQuery: string) {
  const title = normalizeForScore(entry.title);
  const uploader = normalizeForScore(entry.uploader ?? entry.channel);
  const query = normalizeForScore(originalQuery);

  let score = 0;

  if (uploader.endsWith("topic")) score += 100;

  if (entry.uploader?.match(/\s-\sTopic$/i) || entry.channel?.match(/\s-\sTopic$/i)) {
    score += 100;
  }

  if (title.includes("official audio")) score += 80;
  if (title.includes("official music video")) score += 60;
  if (title.includes("official video")) score += 50;
  if (uploader.includes("vevo")) score += 45;
  if (uploader.includes("official")) score += 35;
  if (title.includes("provided to youtube")) score += 40;

  const queryWords = query.split(" ").filter((word) => word.length > 2);

  const matchedWords = queryWords.filter(
    (word) => title.includes(word) || uploader.includes(word)
  );

  score += matchedWords.length * 6;

  if (entry.duration) {
    if (entry.duration >= 90 && entry.duration <= 480) score += 20;
    if (entry.duration < 60) score -= 50;
    if (entry.duration > 900) score -= 60;
  }

  if (isBadUpload(title)) score -= 90;

  if (title.includes("lyrics") || title.includes("lyric video")) {
    score -= 15;
  }

  return score;
}

function sortYouTubeResultsByOfficialPriority(
  entries: YtDlpEntry[],
  originalQuery: string
) {
  return [...entries].sort((a, b) => {
    const scoreA = scoreYouTubeEntry(a, originalQuery);
    const scoreB = scoreYouTubeEntry(b, originalQuery);

    return scoreB - scoreA;
  });
}

// ── MusicBrainz catalog search ───────────────────────────────────────────────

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

async function enrichTopArtistsWithImages(
  artists: MusicBrainzArtistSearchItem[],
  amount = 1
): Promise<MusicBrainzArtistSearchItem[]> {
  const topArtists = artists.slice(0, amount);
  const restArtists = artists.slice(amount);

  const enrichedTopArtists = await Promise.all(
    topArtists.map(async (artist) => ({
      ...artist,
      imageUrl: await getArtistImageUrlFromMusicBrainz(artist.id),
    }))
  );

  return [...enrichedTopArtists, ...restArtists];
}

async function searchMusicBrainzArtists(
  query: string
): Promise<MusicBrainzArtistSearchItem[]> {
  const key = cacheKey("artist-search", query);

  if (artistSearchCache.has(key)) {
    return artistSearchCache.get(key) ?? [];
  }

  try {
    const url = new URL("https://musicbrainz.org/ws/2/artist/");
    url.searchParams.set("query", query);
    url.searchParams.set("fmt", "json");
    url.searchParams.set("limit", "8");

    const response = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)",
      },
    });

    if (!response.ok) {
      artistSearchCache.set(key, []);
      return [];
    }

    const data = (await response.json()) as MusicBrainzArtistSearchResponse;
    const artists = data.artists ?? [];

    const mappedArtists = artists.map((artist) => ({
      id: artist.id,
      name: artist.name,
      type: artist.type,
      country: artist.country,
      disambiguation: artist.disambiguation,
      score: artist.score,
    }));

    artistSearchCache.set(key, mappedArtists);

    return mappedArtists;
  } catch {
    artistSearchCache.set(key, []);
    return [];
  }
}

function sortArtistsByBestMatch(
  artists: MusicBrainzArtistSearchItem[],
  query: string
) {
  const normalizedQuery = normalizeText(query);

  return [...artists].sort((a, b) => {
    const aName = normalizeText(a.name);
    const bName = normalizeText(b.name);

    let scoreA = a.score ?? 0;
    let scoreB = b.score ?? 0;

    if (aName === normalizedQuery) scoreA += 100;
    if (bName === normalizedQuery) scoreB += 100;

    if (a.type === "Person" || a.type === "Group") scoreA += 10;
    if (b.type === "Person" || b.type === "Group") scoreB += 10;

    return scoreB - scoreA;
  });
}

function isBadAlbumTitle(title?: string) {
  const normalized = normalizeText(title);

  const badWords = [
    "deluxe",
    "expanded",
    "anniversary",
    "remaster",
    "remastered",
    "reissue",
    "bonus",
    "instrumental",
    "instrumentals",
    "commentary",
    "karaoke",
    "clean",
    "edited",
    "tour edition",
    "special edition",
    "collector",
    "greatest hits",
    "singles",
    "live",
    "sped up",
    "slowed",
    "nightcore",
  ];

  return badWords.some((word) => normalized.includes(word));
}

function isStudioAlbumReleaseGroup(releaseGroup: {
  title: string;
  "primary-type"?: string;
  "secondary-types"?: string[];
  disambiguation?: string;
}) {
  if (releaseGroup["primary-type"] !== "Album") return false;

  const blockedSecondaryTypes = [
    "Compilation",
    "Live",
    "Remix",
    "Soundtrack",
    "Spokenword",
    "Interview",
    "Audiobook",
    "Demo",
    "DJ-mix",
    "Mixtape/Street",
  ];

  const secondaryTypes = releaseGroup["secondary-types"] ?? [];

  if (secondaryTypes.some((type) => blockedSecondaryTypes.includes(type))) {
    return false;
  }

  if (isBadAlbumTitle(releaseGroup.title)) return false;
  if (isBadAlbumTitle(releaseGroup.disambiguation)) return false;

  return true;
}

async function searchMusicBrainzAlbumsByArtist(
  artistId: string,
  artistName: string
): Promise<MusicBrainzReleaseGroupSearchItem[]> {
  const key = cacheKey("albums", artistId, artistName);

  if (albumSearchCache.has(key)) {
    return albumSearchCache.get(key) ?? [];
  }

  try {
    const url = new URL("https://musicbrainz.org/ws/2/release-group/");

    url.searchParams.set("artist", artistId);
    url.searchParams.set("type", "album");
    url.searchParams.set("release-group-status", "website-default");
    url.searchParams.set("inc", "artist-credits");
    url.searchParams.set("fmt", "json");
    url.searchParams.set("limit", "50");

    const response = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)",
      },
    });

    if (!response.ok) {
      albumSearchCache.set(key, []);
      return [];
    }

    const data = (await response.json()) as MusicBrainzReleaseGroupSearchResponse;
    const releaseGroups = data["release-groups"] ?? [];

    const filteredReleaseGroups = releaseGroups
      .filter(isStudioAlbumReleaseGroup)
      .slice(0, 12);

    const albums = await Promise.all(
      filteredReleaseGroups.map(async (releaseGroup) => {
        const coverUrl =
          (await getCoverArtUrl(releaseGroup.id, undefined)) ??
          "/fallback-cover.png";

        return {
          id: releaseGroup.id,
          title: releaseGroup.title,
          artist: getArtistCreditName(releaseGroup["artist-credit"], artistName),
          type: releaseGroup["primary-type"],
          firstReleaseDate: releaseGroup["first-release-date"],
          coverUrl,
          score: releaseGroup.score,
        } satisfies MusicBrainzReleaseGroupSearchItem;
      })
    );

    const sortedAlbums = albums.sort((a, b) => {
      const yearA = Number(a.firstReleaseDate?.split("-")[0] ?? 0);
      const yearB = Number(b.firstReleaseDate?.split("-")[0] ?? 0);

      return yearB - yearA;
    });

    albumSearchCache.set(key, sortedAlbums);

    return sortedAlbums;
  } catch {
    albumSearchCache.set(key, []);
    return [];
  }
}

// ── yt-dlp helpers ───────────────────────────────────────────────────────────

async function findYtDlp(): Promise<string> {
  const candidates = [
    "yt-dlp",
    "yt-dlp.exe",
    "/usr/local/bin/yt-dlp",
    "/usr/bin/yt-dlp",
    path.join(app.getPath("userData"), "yt-dlp"),
    path.join(app.getPath("userData"), "yt-dlp.exe"),
  ];

  for (const bin of candidates) {
    try {
      await execFileAsync(bin, ["--version"], {
        windowsHide: true,
      });

      return bin;
    } catch {
      // try next
    }
  }

  throw new Error("yt-dlp not found. Please install it or add it to PATH.");
}

function parseYtDlpLines(stdout: string): YtDlpEntry[] {
  return stdout
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line) as YtDlpEntry;
      } catch {
        return null;
      }
    })
    .filter((entry): entry is YtDlpEntry => Boolean(entry?.id));
}

async function searchYouTubeSongs(
  query: string,
  limit = 6
): Promise<EnrichedYtEntry[]> {
  const bin = await findYtDlp();

  const safeLimit = Math.min(Math.max(limit, 1), 8);
  const searchLimit = Math.min(Math.max(safeLimit * 2, 10), 15);
  const ytQuery = `${query} official audio topic`;

  const { stdout } = await execFileAsync(
    bin,
    [
      `ytsearch${searchLimit}:${ytQuery}`,
      "--dump-json",
      "--no-download",
      "--flat-playlist",
      "--no-warnings",
    ],
    {
      maxBuffer: 10 * 1024 * 1024,
      windowsHide: true,
    }
  );

  const rawResults = parseYtDlpLines(stdout);

  const sortedResults = sortYouTubeResultsByOfficialPriority(
    rawResults,
    query
  ).slice(0, safeLimit);

  const enrichedResults = await Promise.all(
    sortedResults.map((entry) => enrichYouTubeResult(entry))
  );

  return enrichedResults;
}

// ── IPC ──────────────────────────────────────────────────────────────────────

ipcMain.handle(
  "album-tracks",
  async (
    _event,
    payload: {
      releaseGroupId: string;
      fallbackAlbumTitle?: string;
      fallbackArtistName?: string;
      fallbackCoverUrl?: string;
    }
  ) => {
    try {
      const result = await getOfficialAlbumTracklist(payload);

      if (!result) {
        return {
          ok: false,
          error: "Official album tracklist was not found.",
        };
      }

      return {
        ok: true,
        result,
      };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
);

ipcMain.handle("yt-search", async (_event, query: string, limit = 6) => {
  try {
    if (!query.trim()) {
      return {
        ok: true,
        results: [],
      };
    }

    const results = await searchYouTubeSongs(query, limit);

    return {
      ok: true,
      results,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
});

ipcMain.handle("catalog-search", async (_event, query: string) => {
  try {
    const cleanQuery = query.trim();

    if (!cleanQuery) {
      return {
        ok: true,
        results: {
          songs: [],
          artists: [],
          albums: [],
        } satisfies CatalogSearchResponse,
      };
    }

    const [songs, foundArtists] = await Promise.all([
      searchYouTubeSongs(cleanQuery, 6),
      searchMusicBrainzArtists(cleanQuery),
    ]);

    const sortedArtists = sortArtistsByBestMatch(foundArtists, cleanQuery);

    const artists = await enrichTopArtistsWithImages(sortedArtists, 1);
    const mainArtist = artists[0];

    let albums: MusicBrainzReleaseGroupSearchItem[] = [];

    if (mainArtist) {
      albums = await searchMusicBrainzAlbumsByArtist(
        mainArtist.id,
        mainArtist.name
      );
    }

    return {
      ok: true,
      results: {
        songs,
        artists,
        albums,
      } satisfies CatalogSearchResponse,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
});

ipcMain.handle("yt-resolve", async (_event, videoId: string) => {
  try {
    if (!videoId.trim()) {
      return {
        ok: false,
        error: "Missing YouTube video ID.",
      };
    }

    const bin = await findYtDlp();
    const url = `https://www.youtube.com/watch?v=${videoId}`;

    const { stdout } = await execFileAsync(
      bin,
      [
        url,
        "-f",
        "bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio",
        "-g",
        "--no-warnings",
      ],
      {
        maxBuffer: 2 * 1024 * 1024,
        windowsHide: true,
      }
    );

    const streamUrl = stdout.trim().split("\n")[0];

    if (!streamUrl) {
      return {
        ok: false,
        error: "yt-dlp did not return a stream URL.",
      };
    }

    return {
      ok: true,
      streamUrl,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
});

// ── Window ───────────────────────────────────────────────────────────────────

function createWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.focus();
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: "Lerify Reborn",
    backgroundColor: "#09090b",
    webPreferences: {
      preload: path.join(__dirname, "preload.mjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();

  app.on("activate", () => {
    createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});