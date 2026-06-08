import { mockAudioProvider } from "../providers/audio/mockAudioProvider";
import { archiveMetadataProvider } from "../providers/metadata/archiveMetadataProvider";
import { Track } from "../types/music";
import { MusicService } from "./MusicService";

export const musicService = new MusicService(
  {
    ...archiveMetadataProvider,
    async getAllTracks(): Promise<Track[]> {
      // If the original provider already has getAllTracks, call it; otherwise fall back to search with an empty query.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const providerAny = archiveMetadataProvider as any;
      if (typeof providerAny.getAllTracks === "function") {
        return providerAny.getAllTracks();
      }
      return archiveMetadataProvider.search("");
    }
  },
  mockAudioProvider
);