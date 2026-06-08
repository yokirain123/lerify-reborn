import type { Track } from "../../types/music";

export const mockAudioProvider = {
  id: "mock-audio",
  name: "Mock Audio",

  async resolveStreamUrl(track: Track): Promise<string> {
    return track.streamUrl;
  },
};