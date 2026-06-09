import { ytdlpAudioProvider } from "../providers/audio/ytdlpAudioProvider";
import { youtubeMetadataProvider } from "../providers/metadata/youtubeMetadataProvider";
import { MusicService } from "./MusicService";

export const youtubeMusicService = new MusicService(
  youtubeMetadataProvider,
  ytdlpAudioProvider
);

export const musicService = youtubeMusicService;