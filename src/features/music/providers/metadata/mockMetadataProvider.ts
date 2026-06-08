import { demoTracks } from "../../data/demoTracks";
import type { Track } from "../../types/music";
import type { MetadataProvider } from "./MetadataProvider";

export const mockMetadataProvider: MetadataProvider = {
  id: "mock-metadata",
  name: "Mock Metadata",

  async getAllTracks(): Promise<Track[]> {
    return demoTracks;
  },

  async search(query: string): Promise<Track[]> {
    const normalizedQuery = query.trim().toLowerCase();

    if (!normalizedQuery) {
      return demoTracks;
    }

    return demoTracks.filter((track) => {
      const searchable = `${track.title} ${track.artist} ${track.album}`;
      return searchable.toLowerCase().includes(normalizedQuery);
    });
  },
};