import { create } from "zustand";
import { demoTracks } from "../data/demoTracks";
import type { Track } from "../types/music";

type PlayerState = {
  currentTrack: Track | null;
  queue: Track[];
  isPlaying: boolean;
  volume: number;
  currentTime: number;
  duration: number;

  playTrack: (track: Track) => void;
  togglePlay: () => void;
  pause: () => void;
  nextTrack: () => void;
  previousTrack: () => void;
  setQueue: (tracks: Track[]) => void;
  setVolume: (volume: number) => void;
  setCurrentTime: (time: number) => void;
  setDuration: (duration: number) => void;
};

export const usePlayerStore = create<PlayerState>((set, get) => ({
  currentTrack: null,
  queue: demoTracks,
  isPlaying: false,
  volume: 0.8,
  currentTime: 0,
  duration: 0,

  playTrack: (track) => {
    const currentTrack = get().currentTrack;

    if (currentTrack?.id === track.id) {
      set({ isPlaying: true });
      return;
    }

    set({
      currentTrack: track,
      isPlaying: true,
      currentTime: 0,
      duration: 0,
    });
  },

  togglePlay: () => {
    const { currentTrack, isPlaying } = get();

    if (!currentTrack) return;

    set({
      isPlaying: !isPlaying,
    });
  },

  pause: () => {
    set({ isPlaying: false });
  },

  nextTrack: () => {
    const { currentTrack, queue } = get();
    const safeQueue = queue.length > 0 ? queue : demoTracks;

    if (!currentTrack) {
      set({
        currentTrack: safeQueue[0],
        isPlaying: true,
        currentTime: 0,
        duration: 0,
      });
      return;
    }

    const currentIndex = safeQueue.findIndex((track) => track.id === currentTrack.id);
    const nextIndex = currentIndex === -1 || currentIndex === safeQueue.length - 1 ? 0 : currentIndex + 1;

    set({
      currentTrack: safeQueue[nextIndex],
      isPlaying: true,
      currentTime: 0,
      duration: 0,
    });
  },

  previousTrack: () => {
    const { currentTrack, queue } = get();
    const safeQueue = queue.length > 0 ? queue : demoTracks;

    if (!currentTrack) {
      set({
        currentTrack: safeQueue[0],
        isPlaying: true,
        currentTime: 0,
        duration: 0,
      });
      return;
    }

    const currentIndex = safeQueue.findIndex((track) => track.id === currentTrack.id);
    const previousIndex = currentIndex <= 0 ? safeQueue.length - 1 : currentIndex - 1;

    set({
      currentTrack: safeQueue[previousIndex],
      isPlaying: true,
      currentTime: 0,
      duration: 0,
    });
  },

  setQueue: (tracks) => {
    set({
      queue: tracks.length > 0 ? tracks : demoTracks,
    });
  },

  setVolume: (volume) => {
    set({ volume });
  },

  setCurrentTime: (time) => {
    set({ currentTime: time });
  },

  setDuration: (duration) => {
    set({ duration });
  },
}));