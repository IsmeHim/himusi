"use client";

import { create } from "zustand";
import type { RepeatMode, Track } from "@/types/music";

interface PlayerState {
  currentTrack: Track | null;
  queue: Track[];
  currentIndex: number;
  isPlaying: boolean;
  isLoadingStream: boolean;
  error: string | null;
  currentTime: number;
  duration: number;
  volume: number;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  isFullPlayerOpen: boolean;
  activeInstance: string | null;
  playbackMode: "piped" | "youtube" | null;
  streamRequestId: number;
  pendingSeekTime: number | null;
  playCommandId: number;

  playTrack: (track: Track, newQueue?: Track[]) => void;
  playQueue: (tracks: Track[], startIndex?: number, shuffle?: boolean) => void;
  togglePlay: () => void;
  setIsPlaying: (playing: boolean) => void;
  setIsLoadingStream: (loading: boolean) => void;
  setError: (error: string | null) => void;
  setActiveInstance: (instance: string | null) => void;
  setPlaybackMode: (mode: "piped" | "youtube" | null) => void;
  setProgress: (currentTime: number, duration?: number) => void;
  seekTo: (time: number) => void;
  clearPendingSeek: () => void;
  setVolume: (volume: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  playNext: (fromEnded?: boolean) => void;
  playPrevious: () => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  removeFromQueue: (index: number) => void;
  clearUpcomingQueue: () => void;
  setFullPlayerOpen: (open: boolean) => void;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  currentTrack: null,
  queue: [],
  currentIndex: -1,
  isPlaying: false,
  isLoadingStream: false,
  error: null,
  currentTime: 0,
  duration: 0,
  volume: 1,
  isShuffle: false,
  repeatMode: "off",
  isFullPlayerOpen: false,
  activeInstance: null,
  playbackMode: null,
  streamRequestId: 0,
  pendingSeekTime: null,
  playCommandId: 0,

  playTrack: (track, newQueue) => {
    const state = get();
    const queue = newQueue && newQueue.length > 0 ? newQueue : state.queue.length > 0 ? state.queue : [track];
    let index = queue.findIndex((t) => t.videoId === track.videoId);
    let finalQueue = queue;

    if (index === -1) {
      finalQueue = [track, ...queue];
      index = 0;
    }

    set({
      currentTrack: track,
      queue: finalQueue,
      currentIndex: index,
      isPlaying: true,
      isLoadingStream: true,
      error: null,
      currentTime: 0,
      duration: track.duration || 0,
      streamRequestId: state.streamRequestId + 1,
    });
  },

  playQueue: (tracks, startIndex = 0, shuffle = false) => {
    if (!tracks.length) return;
    const finalQueue = shuffle ? shuffleArray(tracks) : [...tracks];
    const safeIndex = Math.max(0, Math.min(startIndex, finalQueue.length - 1));
    const track = finalQueue[safeIndex];

    set((state) => ({
      currentTrack: track,
      queue: finalQueue,
      currentIndex: safeIndex,
      isShuffle: shuffle ? true : state.isShuffle,
      isPlaying: true,
      isLoadingStream: true,
      error: null,
      currentTime: 0,
      duration: track.duration || 0,
      streamRequestId: state.streamRequestId + 1,
    }));
  },

  togglePlay: () => {
    const state = get();
    if (!state.currentTrack) return;
    set({
      isPlaying: !state.isPlaying,
      playCommandId: state.playCommandId + 1,
    });
  },

  setIsPlaying: (playing) => set({ isPlaying: playing }),
  setIsLoadingStream: (loading) => set({ isLoadingStream: loading }),
  setError: (error) => set({ error }),
  setActiveInstance: (instance) => set({ activeInstance: instance }),
  setPlaybackMode: (mode) => set({ playbackMode: mode }),

  setProgress: (currentTime, duration) =>
    set((state) => ({
      currentTime,
      duration:
        typeof duration === "number" && Number.isFinite(duration) && duration > 0
          ? duration
          : state.duration,
    })),

  seekTo: (time) =>
    set({
      currentTime: Math.max(0, time),
      pendingSeekTime: Math.max(0, time),
    }),

  clearPendingSeek: () => set({ pendingSeekTime: null }),

  setVolume: (volume) => set({ volume: Math.max(0, Math.min(1, volume)) }),

  toggleShuffle: () => set((state) => ({ isShuffle: !state.isShuffle })),

  cycleRepeat: () =>
    set((state) => {
      const order: RepeatMode[] = ["off", "all", "one"];
      const next = order[(order.indexOf(state.repeatMode) + 1) % order.length];
      return { repeatMode: next };
    }),

  playNext: (fromEnded = false) => {
    const state = get();
    const { queue, currentIndex, isShuffle, repeatMode, currentTrack } = state;
    if (!queue.length || !currentTrack) return;

    if (fromEnded && repeatMode === "one") {
      set({
        currentTime: 0,
        pendingSeekTime: 0,
        isPlaying: true,
        playCommandId: state.playCommandId + 1,
      });
      return;
    }

    let nextIndex: number;
    if (isShuffle && queue.length > 1) {
      do {
        nextIndex = Math.floor(Math.random() * queue.length);
      } while (nextIndex === currentIndex);
    } else {
      nextIndex = currentIndex + 1;
      if (nextIndex >= queue.length) {
        if (repeatMode === "all" || !fromEnded) {
          nextIndex = 0;
        } else {
          set({ isPlaying: false });
          return;
        }
      }
    }

    const nextTrack = queue[nextIndex];
    set({
      currentTrack: nextTrack,
      currentIndex: nextIndex,
      isPlaying: true,
      isLoadingStream: true,
      error: null,
      currentTime: 0,
      duration: nextTrack.duration || 0,
      streamRequestId: state.streamRequestId + 1,
    });
  },

  playPrevious: () => {
    const state = get();
    const { queue, currentIndex, currentTime, currentTrack } = state;
    if (!queue.length || !currentTrack) return;

    // If more than 3 seconds into the song, restart the current track
    if (currentTime > 3) {
      set({
        currentTime: 0,
        pendingSeekTime: 0,
        isPlaying: true,
        playCommandId: state.playCommandId + 1,
      });
      return;
    }

    const prevIndex = currentIndex > 0 ? currentIndex - 1 : queue.length - 1;
    const prevTrack = queue[prevIndex];
    set({
      currentTrack: prevTrack,
      currentIndex: prevIndex,
      isPlaying: true,
      isLoadingStream: true,
      error: null,
      currentTime: 0,
      duration: prevTrack.duration || 0,
      streamRequestId: state.streamRequestId + 1,
    });
  },

  reorderQueue: (fromIndex, toIndex) => {
    const state = get();
    const { queue, currentTrack } = state;
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= queue.length ||
      toIndex >= queue.length
    ) {
      return;
    }

    const updated = [...queue];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);

    const nextCurrentIndex = currentTrack
      ? updated.findIndex((t) => t.videoId === currentTrack.videoId)
      : state.currentIndex;

    set({
      queue: updated,
      currentIndex: nextCurrentIndex,
    });
  },

  removeFromQueue: (index) => {
    const state = get();
    const { queue, currentIndex } = state;
    if (index < 0 || index >= queue.length) return;

    const updated = queue.filter((_, i) => i !== index);

    // If queue is now empty
    if (updated.length === 0) {
      set({
        queue: [],
        currentTrack: null,
        currentIndex: -1,
        isPlaying: false,
        isFullPlayerOpen: false,
      });
      return;
    }

    // If removing the currently playing track, play the next available track
    if (index === currentIndex) {
      const nextIndex = Math.min(index, updated.length - 1);
      const nextTrack = updated[nextIndex];
      set({
        queue: updated,
        currentTrack: nextTrack,
        currentIndex: nextIndex,
        isPlaying: true,
        isLoadingStream: true,
        error: null,
        currentTime: 0,
        duration: nextTrack.duration || 0,
        streamRequestId: state.streamRequestId + 1,
      });
      return;
    }

    const adjustedIndex = index < currentIndex ? currentIndex - 1 : currentIndex;
    set({
      queue: updated,
      currentIndex: adjustedIndex,
    });
  },

  clearUpcomingQueue: () => {
    const state = get();
    if (!state.currentTrack) return;
    set({
      queue: [state.currentTrack],
      currentIndex: 0,
    });
  },

  setFullPlayerOpen: (open) => set({ isFullPlayerOpen: open }),
}));
