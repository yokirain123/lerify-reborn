import type { Track } from "../../types/music";

export interface MetadataProvider {
  id: string;
  name: string;

  search(query: string): Promise<Track[]>;
  getAllTracks(): Promise<Track[]>;
}