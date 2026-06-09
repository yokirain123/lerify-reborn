import type { Track } from "../../types/music";

type YtResolveResult = {
  ok: boolean;
  streamUrl?: string;
  error?: string;
};

type YtSearchResult = {
  ok: boolean;
  results?: {
    id: string;
    title?: string;
    uploader?: string;
    channel?: string;
    duration?: number;
  }[];
  error?: string;
};

type CachedStream = {
  url: string;
  expiresAt: number;
};

const cache = new Map<string, CachedStream>();
const STREAM_CACHE_TTL = 30 * 60 * 1000;

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/\[.*?\]/g, "")
    .replace(/official|audio|video|lyrics|visualizer|remastered/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pickBestYouTubeResult(
  results: NonNullable<YtSearchResult["results"]>,
  track: Track
) {
  const wantedTitle = normalizeText(track.title);
  const wantedArtist = normalizeText(track.artist);

  const scored = results.map((result) => {
    const ytTitle = normalizeText(result.title ?? "");
    const ytUploader = normalizeText(result.uploader ?? result.channel ?? "");

    let score = 0;

    if (ytTitle.includes(wantedTitle)) score += 5;
    if (ytTitle.includes(wantedArtist)) score += 4;
    if (ytUploader.includes(wantedArtist)) score += 3;

    if (ytTitle.includes("official audio")) score += 3;
    if (ytTitle.includes("topic")) score += 2;
    if (ytUploader.includes("topic")) score += 2;

    if (ytTitle.includes("live")) score -= 4;
    if (ytTitle.includes("cover")) score -= 4;
    if (ytTitle.includes("reaction")) score -= 5;
    if (ytTitle.includes("karaoke")) score -= 5;
    if (ytTitle.includes("sped up")) score -= 3;
    if (ytTitle.includes("slowed")) score -= 3;
    if (ytTitle.includes("nightcore")) score -= 3;

    return {
      result,
      score,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  return scored[0]?.result;
}

async function resolveVideoIdFromSearch(track: Track, query: string): Promise<string> {
  if (!window.ytBridge) {
    throw new Error("yt-dlp bridge not available.");
  }

  const searchQuery = `${query} official audio`;

  const result = (await window.ytBridge.search(searchQuery, 8)) as YtSearchResult;

  if (!result.ok) {
    throw new Error(result.error ?? "YouTube search failed.");
  }

  const entries = result.results ?? [];

  if (entries.length === 0) {
    throw new Error("No YouTube results found.");
  }

  const best = pickBestYouTubeResult(entries, track);

  if (!best?.id) {
    throw new Error("Could not find a matching YouTube video.");
  }

  return best.id;
}

async function resolveStreamByVideoId(videoId: string): Promise<string> {
  if (!window.ytBridge) {
    throw new Error("yt-dlp bridge not available.");
  }

  const cached = cache.get(videoId);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }

  cache.delete(videoId);

  const result = (await window.ytBridge.resolve(videoId)) as YtResolveResult;

  if (!result.ok || !result.streamUrl) {
    throw new Error(result.error ?? "Could not resolve stream URL.");
  }

  cache.set(videoId, {
    url: result.streamUrl,
    expiresAt: Date.now() + STREAM_CACHE_TTL,
  });

  return result.streamUrl;
}

export const ytdlpAudioProvider = {
  id: "yt-dlp",
  name: "yt-dlp",

  async resolveStreamUrl(track: Track): Promise<string> {
    if (track.streamUrl.startsWith("yt-dlp:")) {
      const videoId = track.streamUrl.replace("yt-dlp:", "");
      return resolveStreamByVideoId(videoId);
    }

    if (track.streamUrl.startsWith("yt-search:")) {
      const query = track.streamUrl.replace("yt-search:", "");
      const videoId = await resolveVideoIdFromSearch(track, query);
      return resolveStreamByVideoId(videoId);
    }

    return track.streamUrl;
  },
};