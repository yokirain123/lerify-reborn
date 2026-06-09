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

type YtSearchResult = {
  ok: boolean;
  results?: YtDlpEntry[];
  error?: string;
};

function formatDuration(seconds?: number): string {
  if (!seconds) return "?:??";

  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);

  return `${m}:${s.toString().padStart(2, "0")}`;
}

function getFallbackThumbnail(entry: YtDlpEntry): string {
  if (entry.thumbnail) return entry.thumbnail;

  if (entry.thumbnails && entry.thumbnails.length > 0) {
    const mid = entry.thumbnails[Math.floor(entry.thumbnails.length / 2)];
    return mid.url;
  }

  return `https://i.ytimg.com/vi/${entry.id}/mqdefault.jpg`;
}

function getTitle(entry: YtDlpEntry): string {
  return entry.cleanTitle?.trim() || entry.title?.trim() || entry.id;
}

function getArtist(entry: YtDlpEntry): string {
  return (
    entry.cleanArtist?.trim() ||
    entry.uploader?.trim() ||
    entry.channel?.trim() ||
    "Unknown Artist"
  );
}

function getAlbum(entry: YtDlpEntry): string {
  if (entry.album?.trim()) {
    return entry.year ? `${entry.album} • ${entry.year}` : entry.album;
  }

  return "YouTube";
}

function getCoverUrl(entry: YtDlpEntry): string {
  return entry.coverUrl?.trim() || getFallbackThumbnail(entry);
}

function getSource(entry: YtDlpEntry): Track["source"] {
  if (entry.metadataSource === "listenbrainz") {
    return "YouTube + ListenBrainz";
  }

  if (entry.metadataSource === "musicbrainz") {
    return "YouTube + MusicBrainz";
  }

  return "YouTube";
}

export const youtubeMetadataProvider = {
  id: "youtube",
  name: "YouTube",

  async search(query: string): Promise<Track[]> {
    if (!window.ytBridge) {
      throw new Error(
        "yt-dlp bridge not available. Make sure you're running in Electron."
      );
    }

    const result = (await window.ytBridge.search(query, 6)) as YtSearchResult;

    if (!result.ok) {
      throw new Error(result.error ?? "YouTube search failed.");
    }

    const entries = result.results ?? [];

    return entries.map((entry): Track => ({
      id: `yt-${entry.id}`,
      title: getTitle(entry),
      artist: getArtist(entry),
      album: getAlbum(entry),
      coverUrl: getCoverUrl(entry),
      streamUrl: `yt-dlp:${entry.id}`,
      duration: formatDuration(entry.duration),
      source: getSource(entry),
    }));
  },

  async getAllTracks(): Promise<Track[]> {
    return [];
  },
};