/// <reference types="vite/client" />

type YtSearchResult = {
  ok: boolean;
  results?: unknown[];
  error?: string;
};

type YtResolveResult = {
  ok: boolean;
  streamUrl?: string;
  error?: string;
};

interface Window {
  ipcRenderer: {
    on: (...args: Parameters<import("electron").IpcRenderer["on"]>) => import("electron").IpcRenderer;
    off: (...args: Parameters<import("electron").IpcRenderer["off"]>) => import("electron").IpcRenderer;
    send: (...args: Parameters<import("electron").IpcRenderer["send"]>) => void;
    invoke: (...args: Parameters<import("electron").IpcRenderer["invoke"]>) => Promise<unknown>;
  };
  ytBridge: {
    search: (query: string, limit?: number) => Promise<YtSearchResult>;
    resolve: (videoId: string) => Promise<YtResolveResult>;
  };
}

export {};

declare global {
  interface Window {
    ytBridge?: {
      search: (
        query: string,
        limit?: number
      ) => Promise<{
        ok: boolean;
        results?: unknown[];
        error?: string;
      }>;

      searchCatalog: (
        query: string
      ) => Promise<{
        ok: boolean;
        results?: {
          songs: unknown[];
          artists: {
            id: string;
            name: string;
            type?: string;
            country?: string;
            disambiguation?: string;
            score?: number;
          }[];
          albums: {
            id: string;
            title: string;
            artist: string;
            type?: string;
            firstReleaseDate?: string;
            coverUrl?: string;
            score?: number;
          }[];
        };
        error?: string;
      }>;
albumTracks: (payload: {
  releaseGroupId: string;
  fallbackAlbumTitle?: string;
  fallbackArtistName?: string;
  fallbackCoverUrl?: string;
}) => Promise<{
  ok: boolean;
  result?: {
    album: {
      id: string;
      releaseId?: string;
      title: string;
      artist: string;
      firstReleaseDate?: string;
      coverUrl?: string;
    };
    tracks: {
      id: string;
      title: string;
      artist: string;
      durationMs?: number;
      position: number;
      discNumber: number;
      trackNumber: string;
      recordingMbid?: string;
    }[];
  };
  error?: string;
}>;
      resolve: (
        videoId: string
      ) => Promise<{
        ok: boolean;
        streamUrl?: string;
        error?: string;
      }>;
    };
  }
}