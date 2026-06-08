import type { Track } from "../../types/music";

export interface AudioProvider {
  id: string;
  name: string;

  resolveStreamUrl(track: Track): Promise<string>;
}