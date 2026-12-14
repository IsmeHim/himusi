"use client";

import { create } from "zustand";
import type { RepeatMode, Track } from "@/types/music";

export const MAX_QUEUE_SIZE = 20;

interface PlayerState {
  currentTrack: Track | null;
  queue: Track[];
  currentIndex: number;
  isPlaying: boolean;
  isLoadingStream: boolean;
  isAutoFillingQueue: boolean;
  error: string | null;
  currentTime: number;
  duration: number;
  volume: number;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  isFullPlayerOpen: boolean;
  mediaMode: "audio" | "video";
  videoCaptions: boolean;
  videoQuality: "default" | "hd1080" | "hd720" | "large" | "medium";
  activeInstance: string | null;
  playbackMode: "piped" | "youtube" | null;
  streamRequestId: number;
  pendingSeekTime: number | null;
  playCommandId: number;

  playTrack: (track: Track, newQueue?: Track[]) => void;
  playQueue: (tracks: Track[], startIndex?: number, shuffle?: boolean) => void;
  addToQueue: (track: Track, insertNext?: boolean) => void;
  appendAutoFillTracks: (tracks: Track[]) => void;
  setIsAutoFillingQueue: (loading: boolean) => void;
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
  setMediaMode: (mode: "audio" | "video") => void;
  toggleVideoCaptions: () => void;
  setVideoQuality: (q: "default" | "hd1080" | "hd720" | "large" | "medium") => void;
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
  isAutoFillingQueue: false,
  error: null,
  currentTime: 0,
  duration: 0,
  volume: 1,
  isShuffle: false,
  repeatMode: "off",
  isFullPlayerOpen: false,
  mediaMode: "audio",
  videoCaptions: false,
  videoQuality: "default",
  activeInstance: null,
  playbackMode: null,
  streamRequestId: 0,
  pendingSeekTime: null,
  playCommandId: 0,

  playTrack: (track, newQueue) => {
    const state = get();
    const rawQueue =
      newQueue && newQueue.length > 0
        ? newQueue
        : state.queue.length > 0
        ? state.queue
        : [track];

    let index = rawQueue.findIndex((t) => t.videoId === track.videoId);
    let finalQueue = [...rawQueue];

    if (index === -1) {
      finalQueue = [track, ...finalQueue];
      index = 0;
    }

    // Keep queue capped at MAX_QUEUE_SIZE (20), starting around the selected track
    if (finalQueue.length > MAX_QUEUE_SIZE) {
      const start = Math.max(0, Math.min(index, finalQueue.length - MAX_QUEUE_SIZE));
      finalQueue = finalQueue.slice(start, start + MAX_QUEUE_SIZE);
      index = finalQueue.findIndex((t) => t.videoId === track.videoId);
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
    const shuffled = shuffle ? shuffleArray(tracks) : [...tracks];
    const safeStart = Math.max(0, Math.min(startIndex, shuffled.length - 1));
    const sliced =
      shuffled.length > MAX_QUEUE_SIZE
        ? shuffled.slice(safeStart, safeStart + MAX_QUEUE_SIZE)
        : shuffled;
    const finalIndex = shuffled.length > MAX_QUEUE_SIZE ? 0 : safeStart;
    const track = sliced[finalIndex];

    set((state) => ({
      currentTrack: track,
      queue: sliced,
      currentIndex: finalIndex,
      isShuffle: shuffle ? true : state.isShuffle,
      isPlaying: true,
      isLoadingStream: true,
      error: null,
      currentTime: 0,
      duration: track.duration || 0,
      streamRequestId: state.streamRequestId + 1,
    }));
  },

  addToQueue: (track, insertNext = true) => {
    const state = get();
    // If nothing is playing yet, start playing immediately
    if (!state.currentTrack || state.queue.length === 0) {
      state.playTrack(track, [track]);
      return;
    }

    // Remove duplicate if already in upcoming queue (keep currently playing track untouched)
    const filtered = state.queue.filter(
      (t, i) => t.videoId !== track.videoId || i === state.currentIndex
    );
    const curIdx = filtered.findIndex(
      (t) => t.videoId === state.currentTrack?.videoId
    );

    if (track.videoId === state.currentTrack.videoId) {
      return;
    }

    const updated = [...filtered];
    if (insertNext && curIdx !== -1) {
      updated.splice(curIdx + 1, 0, track);
    } else {
      updated.push(track);
    }

    // Enforce MAX_QUEUE_SIZE (20) by trimming from the end
    const capped = updated.slice(0, MAX_QUEUE_SIZE);
    const nextCurrentIndex = capped.findIndex(
      (t) => t.videoId === state.currentTrack?.videoId
    );

    set({
      queue: capped,
      currentIndex: nextCurrentIndex !== -1 ? nextCurrentIndex : 0,
    });
  },

  appendAutoFillTracks: (tracks) => {
    const state = get();
    if (!tracks.length || state.queue.length >= MAX_QUEUE_SIZE) return;

    const existingIds = new Set(state.queue.map((t) => t.videoId));
    const toAdd: Track[] = [];
    for (const t of tracks) {
      if (state.queue.length + toAdd.length >= MAX_QUEUE_SIZE) break;
      if (!t.videoId || existingIds.has(t.videoId)) continue;
      existingIds.add(t.videoId);
      toAdd.push(t);
    }

    if (toAdd.length === 0) return;

    set({
      queue: [...state.queue, ...toAdd],
    });
  },

  setIsAutoFillingQueue: (isAutoFillingQueue) => set({ isAutoFillingQueue }),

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

    // Endless queue behavior: when a track finishes naturally, remove it from Up Next
    // (e.g. 20 -> 19) so AudioPlayerProvider automatically refills fresh songs back to 20!
    if (fromEnded && queue.length > 1) {
      const remaining = queue.filter((_, i) => i !== currentIndex);
      const nextIndex = isShuffle
        ? Math.floor(Math.random() * remaining.length)
        : Math.min(currentIndex, remaining.length - 1);
      const nextTrack = remaining[nextIndex];

      set({
        currentTrack: nextTrack,
        queue: remaining,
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
  setMediaMode: (mediaMode) => set({ mediaMode }),
  toggleVideoCaptions: () =>
    set((state) => ({ videoCaptions: !state.videoCaptions })),
  setVideoQuality: (videoQuality) => set({ videoQuality }),
}));
