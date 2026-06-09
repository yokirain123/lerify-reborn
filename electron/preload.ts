import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("ytBridge", {
  search: (query: string, limit?: number) =>
    ipcRenderer.invoke("yt-search", query, limit),

  searchCatalog: (query: string) =>
    ipcRenderer.invoke("catalog-search", query),

  resolve: (videoId: string) =>
    ipcRenderer.invoke("yt-resolve", videoId),

  albumTracks: (payload: {
    releaseGroupId: string;
    fallbackAlbumTitle?: string;
    fallbackArtistName?: string;
    fallbackCoverUrl?: string;
  }) => ipcRenderer.invoke("album-tracks", payload),
});