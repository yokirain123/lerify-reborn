import type { Track } from "../../types/music";

type ArchiveSearchResponse = {
  response?: {
    docs?: ArchiveDoc[];
  };
};

type ArchiveDoc = {
  identifier: string;
  title?: string;
  creator?: string | string[];
};

type ArchiveMetadataResponse = {
  files?: ArchiveFile[];
  metadata?: {
    title?: string;
    creator?: string | string[];
  };
};

type ArchiveFile = {
  name: string;
  format?: string;
  size?: string;
};

function getCreatorName(creator?: string | string[]) {
  if (!creator) return "Unknown Artist";
  return Array.isArray(creator) ? creator.join(", ") : creator;
}

function getArtworkUrl(identifier: string) {
  return `https://archive.org/services/img/${identifier}`;
}

function getFileUrl(identifier: string, fileName: string) {
  return `https://archive.org/download/${identifier}/${encodeURIComponent(fileName)}`;
}

function isPlayableMp3(file: ArchiveFile) {
  const name = file.name.toLowerCase();

  return (
    name.endsWith(".mp3") &&
    !name.includes("_64kb") &&
    !name.includes("files.xml") &&
    !name.includes("meta.xml")
  );
}

async function resolveArchiveMp3(identifier: string) {
  const response = await fetch(`https://archive.org/metadata/${identifier}`);

  if (!response.ok) {
    return null;
  }

  const data = (await response.json()) as ArchiveMetadataResponse;
  const files = data.files ?? [];

  const preferredFile =
    files.find((file) => file.format?.toLowerCase().includes("vbr mp3")) ??
    files.find((file) => file.format?.toLowerCase().includes("mp3")) ??
    files.find(isPlayableMp3);

  if (!preferredFile) {
    return null;
  }

  return getFileUrl(identifier, preferredFile.name);
}

export const archiveMetadataProvider = {
  id: "internet-archive",
  name: "Internet Archive",

  async search(query: string): Promise<Track[]> {
    const trimmedQuery = query.trim();

    if (!trimmedQuery) {
      return [];
    }

    const params = new URLSearchParams({
      q: `${trimmedQuery} AND mediatype:audio`,
      fl: "identifier,title,creator",
      rows: "12",
      page: "1",
      output: "json",
    });

    const response = await fetch(
      `https://archive.org/advancedsearch.php?${params.toString()}`
    );

    if (!response.ok) {
      throw new Error("Internet Archive search failed.");
    }

    const data = (await response.json()) as ArchiveSearchResponse;
    const docs = data.response?.docs ?? [];

    const tracks = await Promise.all(
      docs.map(async (doc): Promise<Track | null> => {
        const streamUrl = await resolveArchiveMp3(doc.identifier);

        if (!streamUrl) {
          return null;
        }

        return {
          id: doc.identifier,
          title: doc.title ?? doc.identifier,
          artist: getCreatorName(doc.creator),
          album: "Internet Archive",
          coverUrl: getArtworkUrl(doc.identifier),
          streamUrl,
          duration: "Full",
          source: "Internet Archive",
        };
      })
    );

    return tracks.filter((track): track is Track => track !== null);
  },
};