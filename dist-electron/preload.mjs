"use strict";
const electron = require("electron");
electron.contextBridge.exposeInMainWorld("ytBridge", {
  search: (query, limit) => electron.ipcRenderer.invoke("yt-search", query, limit),
  searchCatalog: (query) => electron.ipcRenderer.invoke("catalog-search", query),
  resolve: (videoId) => electron.ipcRenderer.invoke("yt-resolve", videoId),
  albumTracks: (payload) => electron.ipcRenderer.invoke("album-tracks", payload)
});
