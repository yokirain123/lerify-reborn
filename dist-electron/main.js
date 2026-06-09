import { ipcMain, app, Menu, BrowserWindow } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const albumTracklistCache = /* @__PURE__ */ new Map();
const coverArtCache$1 = /* @__PURE__ */ new Map();
function normalizeText$1(value) {
  return (value ?? "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}
function getArtistCreditName$1(credits, fallbackArtistName = "Unknown Artist") {
  const artist = credits == null ? void 0 : credits.map((credit) => {
    var _a;
    return ((_a = credit.artist) == null ? void 0 : _a.name) ?? credit.name;
  }).filter((name) => Boolean(name)).join(", ");
  return artist || fallbackArtistName;
}
function getTotalTrackCount(release) {
  var _a;
  return ((_a = release.media) == null ? void 0 : _a.reduce((sum, medium) => {
    return sum + Number(medium["track-count"] ?? 0);
  }, 0)) ?? 0;
}
function scoreReleaseForTracklist(release) {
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
  const title = normalizeText$1(release.title);
  const disambiguation = normalizeText$1(release.disambiguation);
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
    "edited"
  ];
  if (badWords.some((word) => combined.includes(word))) {
    score -= 60;
  }
  return score;
}
async function fetchCoverArtFromUrl$1(url) {
  var _a, _b, _c, _d, _e;
  if (coverArtCache$1.has(url)) {
    return coverArtCache$1.get(url);
  }
  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)"
      }
    });
    if (!response.ok) {
      coverArtCache$1.set(url, void 0);
      return void 0;
    }
    const data = await response.json();
    const images = data.images ?? [];
    const frontImage = images.find((image) => image.front) ?? images[0];
    if (!frontImage) {
      coverArtCache$1.set(url, void 0);
      return void 0;
    }
    const coverUrl = ((_a = frontImage.thumbnails) == null ? void 0 : _a["500"]) ?? ((_b = frontImage.thumbnails) == null ? void 0 : _b.large) ?? ((_c = frontImage.thumbnails) == null ? void 0 : _c["1200"]) ?? ((_d = frontImage.thumbnails) == null ? void 0 : _d.small) ?? ((_e = frontImage.thumbnails) == null ? void 0 : _e["250"]) ?? frontImage.image;
    coverArtCache$1.set(url, coverUrl);
    return coverUrl;
  } catch {
    coverArtCache$1.set(url, void 0);
    return void 0;
  }
}
async function getCoverArtUrl$1(releaseGroupId, releaseId, fallbackCoverUrl) {
  if (fallbackCoverUrl && fallbackCoverUrl !== "/fallback-cover.png") {
    return fallbackCoverUrl;
  }
  if (releaseGroupId) {
    const cover = await fetchCoverArtFromUrl$1(
      `https://coverartarchive.org/release-group/${releaseGroupId}`
    );
    if (cover) return cover;
  }
  if (releaseId) {
    const cover = await fetchCoverArtFromUrl$1(
      `https://coverartarchive.org/release/${releaseId}`
    );
    if (cover) return cover;
  }
  return "/fallback-cover.png";
}
async function findBestOfficialRelease(releaseGroupId) {
  const url = new URL("https://musicbrainz.org/ws/2/release/");
  url.searchParams.set("release-group", releaseGroupId);
  url.searchParams.set("status", "official");
  url.searchParams.set("fmt", "json");
  url.searchParams.set("inc", "media+artist-credits");
  url.searchParams.set("limit", "100");
  const response = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)"
    }
  });
  if (!response.ok) {
    return null;
  }
  const data = await response.json();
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
async function lookupReleaseWithTracks(releaseId) {
  const url = new URL(`https://musicbrainz.org/ws/2/release/${releaseId}`);
  url.searchParams.set("fmt", "json");
  url.searchParams.set("inc", "recordings+artist-credits");
  const response = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)"
    }
  });
  if (!response.ok) {
    return null;
  }
  return await response.json();
}
async function getOfficialAlbumTracklist(args) {
  var _a, _b, _c, _d;
  const releaseGroupId = args.releaseGroupId.trim();
  if (!releaseGroupId) {
    return null;
  }
  const cacheKey2 = [
    releaseGroupId,
    args.fallbackAlbumTitle ?? "",
    args.fallbackArtistName ?? ""
  ].map(normalizeText$1).join("::");
  if (albumTracklistCache.has(cacheKey2)) {
    return albumTracklistCache.get(cacheKey2) ?? null;
  }
  try {
    const bestRelease = await findBestOfficialRelease(releaseGroupId);
    if (!bestRelease) {
      albumTracklistCache.set(cacheKey2, null);
      return null;
    }
    const release = await lookupReleaseWithTracks(bestRelease.id);
    if (!release) {
      albumTracklistCache.set(cacheKey2, null);
      return null;
    }
    const albumTitle = release.title ?? bestRelease.title ?? args.fallbackAlbumTitle ?? "Unknown Album";
    const albumArtist = getArtistCreditName$1(
      release["artist-credit"] ?? bestRelease["artist-credit"],
      args.fallbackArtistName ?? "Unknown Artist"
    );
    const coverUrl = await getCoverArtUrl$1(
      releaseGroupId,
      release.id,
      args.fallbackCoverUrl
    );
    const tracks = [];
    for (const medium of release.media ?? []) {
      const discNumber = medium.position ?? 1;
      for (const track of medium.tracks ?? []) {
        const trackTitle = track.title ?? ((_a = track.recording) == null ? void 0 : _a.title);
        if (!trackTitle) continue;
        const position = track.position ?? tracks.length + 1;
        const durationMs = track.length ?? ((_b = track.recording) == null ? void 0 : _b.length);
        tracks.push({
          id: ((_c = track.recording) == null ? void 0 : _c.id) ?? track.id ?? `${release.id}-${discNumber}-${position}`,
          title: trackTitle,
          artist: getArtistCreditName$1(track["artist-credit"], albumArtist),
          durationMs,
          position,
          discNumber,
          trackNumber: track.number ?? String(position),
          recordingMbid: (_d = track.recording) == null ? void 0 : _d.id
        });
      }
    }
    const result = {
      album: {
        id: releaseGroupId,
        releaseId: release.id,
        title: albumTitle,
        artist: albumArtist,
        firstReleaseDate: release.date ?? bestRelease.date,
        coverUrl
      },
      tracks
    };
    albumTracklistCache.set(cacheKey2, result);
    return result;
  } catch {
    albumTracklistCache.set(cacheKey2, null);
    return null;
  }
}
const execFileAsync = promisify(execFile);
const __filename$1 = fileURLToPath(import.meta.url);
const __dirname$1 = path.dirname(__filename$1);
let mainWindow = null;
const coverArtCache = /* @__PURE__ */ new Map();
const artistImageCache = /* @__PURE__ */ new Map();
const artistSearchCache = /* @__PURE__ */ new Map();
const albumSearchCache = /* @__PURE__ */ new Map();
const listenBrainzCache = /* @__PURE__ */ new Map();
const musicBrainzRecordingCache = /* @__PURE__ */ new Map();
function normalizeText(value) {
  return (value ?? "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}
function cacheKey(...parts) {
  return parts.map((part) => normalizeText(part)).join("::");
}
function cleanYouTubeTitle(rawTitle, rawUploader) {
  let title = rawTitle;
  let artist = rawUploader ?? "";
  artist = artist.replace(/\s*-\s*Topic$/i, "").replace(/\s*VEVO$/i, "").replace(/\s*Official$/i, "").replace(/\s*Records$/i, "").replace(/\s*Music$/i, "").trim();
  title = title.replace(/\[[^\]]*\]/g, " ").replace(/\([^)]*\)/g, (match) => {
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
      "provided to youtube"
    ];
    return junkWords.some((word) => lower.includes(word)) ? " " : match;
  }).replace(/\bOfficial Music Video\b/gi, " ").replace(/\bOfficial Video\b/gi, " ").replace(/\bOfficial Audio\b/gi, " ").replace(/\bOfficial Lyric Video\b/gi, " ").replace(/\bLyric Video\b/gi, " ").replace(/\bLyrics\b/gi, " ").replace(/\bVisualizer\b/gi, " ").replace(/\bAudio Only\b/gi, " ").replace(/\bHD\b/gi, " ").replace(/\b4K\b/gi, " ").replace(/\s+/g, " ").trim();
  if (title.includes(" - ")) {
    const [possibleArtist, ...rest] = title.split(" - ");
    if (possibleArtist && rest.length > 0) {
      artist = possibleArtist.trim();
      title = rest.join(" - ").trim();
    }
  }
  title = title.replace(/^["'“”]+|["'“”]+$/g, "").replace(/\s+/g, " ").trim();
  return {
    title: title || rawTitle,
    artist: artist || "Unknown Artist"
  };
}
async function lookupListenBrainzMetadata(artist, recording) {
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
        Accept: "application/json"
      }
    });
    if (!response.ok) {
      listenBrainzCache.set(key, null);
      return null;
    }
    const data = await response.json();
    const metadata = {
      recordingMbid: data.recording_mbid,
      releaseMbid: data.release_mbid,
      releaseGroupMbid: data.release_group_mbid,
      artistName: data.artist_name,
      recordingName: data.recording_name,
      releaseName: data.release_name,
      year: data.release_year ? String(data.release_year) : void 0
    };
    listenBrainzCache.set(key, metadata);
    return metadata;
  } catch {
    listenBrainzCache.set(key, null);
    return null;
  }
}
async function lookupMusicBrainzMetadata(artist, recording) {
  var _a, _b, _c, _d, _e;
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
        "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)"
      }
    });
    if (!response.ok) {
      musicBrainzRecordingCache.set(key, null);
      return null;
    }
    const data = await response.json();
    const recordingResult = (_a = data.recordings) == null ? void 0 : _a[0];
    if (!recordingResult) {
      musicBrainzRecordingCache.set(key, null);
      return null;
    }
    const release = (_b = recordingResult.releases) == null ? void 0 : _b[0];
    const artistName = ((_c = recordingResult["artist-credit"]) == null ? void 0 : _c.map((credit) => {
      var _a2;
      return ((_a2 = credit.artist) == null ? void 0 : _a2.name) ?? credit.name;
    }).filter((name) => Boolean(name)).join(", ")) ?? artist;
    const metadata = {
      recordingMbid: recordingResult.id,
      releaseMbid: release == null ? void 0 : release.id,
      releaseGroupMbid: (_d = release == null ? void 0 : release["release-group"]) == null ? void 0 : _d.id,
      artistName,
      recordingName: recordingResult.title,
      releaseName: release == null ? void 0 : release.title,
      year: (_e = release == null ? void 0 : release.date) == null ? void 0 : _e.split("-")[0]
    };
    musicBrainzRecordingCache.set(key, metadata);
    return metadata;
  } catch {
    musicBrainzRecordingCache.set(key, null);
    return null;
  }
}
async function fetchCoverArtFromUrl(url) {
  var _a, _b, _c, _d, _e;
  if (coverArtCache.has(url)) {
    return coverArtCache.get(url);
  }
  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)"
      }
    });
    if (!response.ok) {
      coverArtCache.set(url, void 0);
      return void 0;
    }
    const data = await response.json();
    const images = data.images ?? [];
    const frontImage = images.find((image) => image.front) ?? images[0];
    if (!frontImage) {
      coverArtCache.set(url, void 0);
      return void 0;
    }
    const coverUrl = ((_a = frontImage.thumbnails) == null ? void 0 : _a["500"]) ?? ((_b = frontImage.thumbnails) == null ? void 0 : _b.large) ?? ((_c = frontImage.thumbnails) == null ? void 0 : _c["1200"]) ?? ((_d = frontImage.thumbnails) == null ? void 0 : _d.small) ?? ((_e = frontImage.thumbnails) == null ? void 0 : _e["250"]) ?? frontImage.image;
    coverArtCache.set(url, coverUrl);
    return coverUrl;
  } catch {
    coverArtCache.set(url, void 0);
    return void 0;
  }
}
async function getCoverArtUrl(releaseGroupMbid, releaseMbid) {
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
  return void 0;
}
async function enrichYouTubeResult(entry) {
  var _a, _b, _c, _d;
  const cleaned = cleanYouTubeTitle(
    entry.title ?? entry.id,
    entry.uploader ?? entry.channel
  );
  let metadata = await lookupListenBrainzMetadata(cleaned.artist, cleaned.title);
  let metadataSource = "listenbrainz";
  if (!(metadata == null ? void 0 : metadata.recordingMbid)) {
    metadata = await lookupMusicBrainzMetadata(cleaned.artist, cleaned.title);
    metadataSource = "musicbrainz";
  }
  if (!(metadata == null ? void 0 : metadata.recordingMbid)) {
    return {
      ...entry,
      cleanTitle: cleaned.title,
      cleanArtist: cleaned.artist,
      album: "YouTube",
      coverUrl: entry.thumbnail ?? ((_b = (_a = entry.thumbnails) == null ? void 0 : _a[0]) == null ? void 0 : _b.url) ?? `https://i.ytimg.com/vi/${entry.id}/mqdefault.jpg`,
      metadataSource: "youtube"
    };
  }
  const coverUrl = await getCoverArtUrl(metadata.releaseGroupMbid, metadata.releaseMbid) ?? entry.thumbnail ?? ((_d = (_c = entry.thumbnails) == null ? void 0 : _c[0]) == null ? void 0 : _d.url) ?? `https://i.ytimg.com/vi/${entry.id}/mqdefault.jpg`;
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
    metadataSource
  };
}
function extractWikidataIdFromUrl(resource) {
  if (!resource) return void 0;
  const match = resource.match(/wikidata\.org\/wiki\/(Q\d+)/i);
  return match == null ? void 0 : match[1];
}
function wikimediaCommonsFileUrl(fileName) {
  const cleanFileName = fileName.replace(/^File:/i, "").trim();
  const encodedFileName = encodeURIComponent(cleanFileName).replace(/%20/g, "_");
  return `https://commons.wikimedia.org/wiki/Special:Redirect/file/${encodedFileName}`;
}
async function getWikidataImageUrl(wikidataId) {
  var _a, _b, _c, _d, _e, _f;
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
        "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)"
      }
    });
    if (!response.ok) {
      artistImageCache.set(key, void 0);
      return void 0;
    }
    const data = await response.json();
    const entity = (_a = data.entities) == null ? void 0 : _a[wikidataId];
    const fileName = (_f = (_e = (_d = (_c = (_b = entity == null ? void 0 : entity.claims) == null ? void 0 : _b.P18) == null ? void 0 : _c[0]) == null ? void 0 : _d.mainsnak) == null ? void 0 : _e.datavalue) == null ? void 0 : _f.value;
    if (!fileName) {
      artistImageCache.set(key, void 0);
      return void 0;
    }
    const imageUrl = wikimediaCommonsFileUrl(fileName);
    artistImageCache.set(key, imageUrl);
    return imageUrl;
  } catch {
    artistImageCache.set(key, void 0);
    return void 0;
  }
}
async function getArtistImageUrlFromMusicBrainz(artistId) {
  var _a;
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
        "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)"
      }
    });
    if (!response.ok) {
      artistImageCache.set(key, void 0);
      return void 0;
    }
    const data = await response.json();
    const relations = data.relations ?? [];
    const wikidataRelation = relations.find((relation) => {
      var _a2;
      const resource = ((_a2 = relation.url) == null ? void 0 : _a2.resource) ?? "";
      return resource.includes("wikidata.org/wiki/Q");
    });
    const wikidataId = extractWikidataIdFromUrl((_a = wikidataRelation == null ? void 0 : wikidataRelation.url) == null ? void 0 : _a.resource);
    if (!wikidataId) {
      artistImageCache.set(key, void 0);
      return void 0;
    }
    const imageUrl = await getWikidataImageUrl(wikidataId);
    artistImageCache.set(key, imageUrl);
    return imageUrl;
  } catch {
    artistImageCache.set(key, void 0);
    return void 0;
  }
}
function normalizeForScore(value) {
  return normalizeText(value);
}
function isBadUpload(title) {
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
    "how to play"
  ];
  return badWords.some((word) => title.includes(word));
}
function scoreYouTubeEntry(entry, originalQuery) {
  var _a, _b;
  const title = normalizeForScore(entry.title);
  const uploader = normalizeForScore(entry.uploader ?? entry.channel);
  const query = normalizeForScore(originalQuery);
  let score = 0;
  if (uploader.endsWith("topic")) score += 100;
  if (((_a = entry.uploader) == null ? void 0 : _a.match(/\s-\sTopic$/i)) || ((_b = entry.channel) == null ? void 0 : _b.match(/\s-\sTopic$/i))) {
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
function sortYouTubeResultsByOfficialPriority(entries, originalQuery) {
  return [...entries].sort((a, b) => {
    const scoreA = scoreYouTubeEntry(a, originalQuery);
    const scoreB = scoreYouTubeEntry(b, originalQuery);
    return scoreB - scoreA;
  });
}
function getArtistCreditName(credits, fallbackArtistName = "Unknown Artist") {
  const artist = credits == null ? void 0 : credits.map((credit) => {
    var _a;
    return ((_a = credit.artist) == null ? void 0 : _a.name) ?? credit.name;
  }).filter((name) => Boolean(name)).join(", ");
  return artist || fallbackArtistName;
}
async function enrichTopArtistsWithImages(artists, amount = 1) {
  const topArtists = artists.slice(0, amount);
  const restArtists = artists.slice(amount);
  const enrichedTopArtists = await Promise.all(
    topArtists.map(async (artist) => ({
      ...artist,
      imageUrl: await getArtistImageUrlFromMusicBrainz(artist.id)
    }))
  );
  return [...enrichedTopArtists, ...restArtists];
}
async function searchMusicBrainzArtists(query) {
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
        "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)"
      }
    });
    if (!response.ok) {
      artistSearchCache.set(key, []);
      return [];
    }
    const data = await response.json();
    const artists = data.artists ?? [];
    const mappedArtists = artists.map((artist) => ({
      id: artist.id,
      name: artist.name,
      type: artist.type,
      country: artist.country,
      disambiguation: artist.disambiguation,
      score: artist.score
    }));
    artistSearchCache.set(key, mappedArtists);
    return mappedArtists;
  } catch {
    artistSearchCache.set(key, []);
    return [];
  }
}
function sortArtistsByBestMatch(artists, query) {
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
function isBadAlbumTitle(title) {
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
    "nightcore"
  ];
  return badWords.some((word) => normalized.includes(word));
}
function isStudioAlbumReleaseGroup(releaseGroup) {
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
    "Mixtape/Street"
  ];
  const secondaryTypes = releaseGroup["secondary-types"] ?? [];
  if (secondaryTypes.some((type) => blockedSecondaryTypes.includes(type))) {
    return false;
  }
  if (isBadAlbumTitle(releaseGroup.title)) return false;
  if (isBadAlbumTitle(releaseGroup.disambiguation)) return false;
  return true;
}
async function searchMusicBrainzAlbumsByArtist(artistId, artistName) {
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
        "User-Agent": "LerifyReborn/0.1.0 (franovckiy14@gmail.com)"
      }
    });
    if (!response.ok) {
      albumSearchCache.set(key, []);
      return [];
    }
    const data = await response.json();
    const releaseGroups = data["release-groups"] ?? [];
    const filteredReleaseGroups = releaseGroups.filter(isStudioAlbumReleaseGroup).slice(0, 12);
    const albums = await Promise.all(
      filteredReleaseGroups.map(async (releaseGroup) => {
        const coverUrl = await getCoverArtUrl(releaseGroup.id, void 0) ?? "/fallback-cover.png";
        return {
          id: releaseGroup.id,
          title: releaseGroup.title,
          artist: getArtistCreditName(releaseGroup["artist-credit"], artistName),
          type: releaseGroup["primary-type"],
          firstReleaseDate: releaseGroup["first-release-date"],
          coverUrl,
          score: releaseGroup.score
        };
      })
    );
    const sortedAlbums = albums.sort((a, b) => {
      var _a, _b;
      const yearA = Number(((_a = a.firstReleaseDate) == null ? void 0 : _a.split("-")[0]) ?? 0);
      const yearB = Number(((_b = b.firstReleaseDate) == null ? void 0 : _b.split("-")[0]) ?? 0);
      return yearB - yearA;
    });
    albumSearchCache.set(key, sortedAlbums);
    return sortedAlbums;
  } catch {
    albumSearchCache.set(key, []);
    return [];
  }
}
async function findYtDlp() {
  const candidates = [
    "yt-dlp",
    "yt-dlp.exe",
    "/usr/local/bin/yt-dlp",
    "/usr/bin/yt-dlp",
    path.join(app.getPath("userData"), "yt-dlp"),
    path.join(app.getPath("userData"), "yt-dlp.exe")
  ];
  for (const bin of candidates) {
    try {
      await execFileAsync(bin, ["--version"], {
        windowsHide: true
      });
      return bin;
    } catch {
    }
  }
  throw new Error("yt-dlp not found. Please install it or add it to PATH.");
}
function parseYtDlpLines(stdout) {
  return stdout.trim().split("\n").filter(Boolean).map((line) => {
    try {
      return JSON.parse(line);
    } catch {
      return null;
    }
  }).filter((entry) => Boolean(entry == null ? void 0 : entry.id));
}
async function searchYouTubeSongs(query, limit = 6) {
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
      "--no-warnings"
    ],
    {
      maxBuffer: 10 * 1024 * 1024,
      windowsHide: true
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
ipcMain.handle(
  "album-tracks",
  async (_event, payload) => {
    try {
      const result = await getOfficialAlbumTracklist(payload);
      if (!result) {
        return {
          ok: false,
          error: "Official album tracklist was not found."
        };
      }
      return {
        ok: true,
        result
      };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
);
ipcMain.handle("yt-search", async (_event, query, limit = 6) => {
  try {
    if (!query.trim()) {
      return {
        ok: true,
        results: []
      };
    }
    const results = await searchYouTubeSongs(query, limit);
    return {
      ok: true,
      results
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
});
ipcMain.handle("catalog-search", async (_event, query) => {
  try {
    const cleanQuery = query.trim();
    if (!cleanQuery) {
      return {
        ok: true,
        results: {
          songs: [],
          artists: [],
          albums: []
        }
      };
    }
    const [songs, foundArtists] = await Promise.all([
      searchYouTubeSongs(cleanQuery, 6),
      searchMusicBrainzArtists(cleanQuery)
    ]);
    const sortedArtists = sortArtistsByBestMatch(foundArtists, cleanQuery);
    const artists = await enrichTopArtistsWithImages(sortedArtists, 1);
    const mainArtist = artists[0];
    let albums = [];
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
        albums
      }
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
});
ipcMain.handle("yt-resolve", async (_event, videoId) => {
  try {
    if (!videoId.trim()) {
      return {
        ok: false,
        error: "Missing YouTube video ID."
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
        "--no-warnings"
      ],
      {
        maxBuffer: 2 * 1024 * 1024,
        windowsHide: true
      }
    );
    const streamUrl = stdout.trim().split("\n")[0];
    if (!streamUrl) {
      return {
        ok: false,
        error: "yt-dlp did not return a stream URL."
      };
    }
    return {
      ok: true,
      streamUrl
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
});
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
      preload: path.join(__dirname$1, "preload.mjs"),
      contextIsolation: true,
      nodeIntegration: false
    }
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
    mainWindow.loadFile(path.join(__dirname$1, "../dist/index.html"));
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
