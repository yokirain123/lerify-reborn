import type { AudioProvider } from "../providers/audio/AudioProvider";
import type { MetadataProvider } from "../providers/metadata/MetadataProvider";
import type { Track } from "../types/music";

export class MusicService {
  constructor(
    private readonly metadataProvider: MetadataProvider,
    private readonly audioProvider: AudioProvider
  ) {}

  async getAllTracks(): Promise<Track[]> {
    return this.metadataProvider.getAllTracks();
  }

  async search(query: string): Promise<Track[]> {
    return this.metadataProvider.search(query);
  }

  async resolveStreamUrl(track: Track): Promise<string> {
    return this.audioProvider.resolveStreamUrl(track);
  }
}