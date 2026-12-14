"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type PlaybackEnginePreference = "auto" | "piped" | "youtube";
export type EqPreset = "normal" | "bass" | "warm" | "vocal";

interface SettingsState {
  // Persisted Preferences
  playbackPreference: PlaybackEnginePreference;
  customPipedInstance: string;
  sleepFadeOut: boolean;
  defaultSearchFilter: "music_songs" | "videos";
  eqPreset: EqPreset;
  searchHistory: string[];
  watchedVideoIds: string[];

  // Live Sleep Timer State (ephemeral)
  sleepEndTime: number | null; // timestamp ms
  sleepAfterTrack: boolean;
  sleepRemainingSec: number;
  isSleepModalOpen: boolean;

  // Preference actions
  setPlaybackPreference: (pref: PlaybackEnginePreference) => void;
  setCustomPipedInstance: (url: string) => void;
  setSleepFadeOut: (enabled: boolean) => void;
  setDefaultSearchFilter: (filter: "music_songs" | "videos") => void;
  setEqPreset: (preset: EqPreset) => void;
  addSearchHistory: (term: string) => void;
  removeSearchHistory: (term: string) => void;
  clearSearchHistory: () => void;
  markVideoWatched: (videoId: string) => void;
  resetSettings: () => void;

  // Sleep Timer actions
  startSleepTimer: (minutes: number) => void;
  setSleepAfterTrack: () => void;
  cancelSleepTimer: () => void;
  setSleepRemainingSec: (sec: number) => void;
  setSleepModalOpen: (open: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      playbackPreference: "auto",
      customPipedInstance: "",
      sleepFadeOut: true,
      defaultSearchFilter: "music_songs",
      eqPreset: "normal",
      searchHistory: [],
      watchedVideoIds: [],

      sleepEndTime: null,
      sleepAfterTrack: false,
      sleepRemainingSec: 0,
      isSleepModalOpen: false,

      setPlaybackPreference: (playbackPreference) => set({ playbackPreference }),
      setCustomPipedInstance: (customPipedInstance) =>
        set({ customPipedInstance: customPipedInstance.trim().replace(/\/+$/, "") }),
      setSleepFadeOut: (sleepFadeOut) => set({ sleepFadeOut }),
      setDefaultSearchFilter: (defaultSearchFilter) => set({ defaultSearchFilter }),
      setEqPreset: (eqPreset) => set({ eqPreset }),

      addSearchHistory: (term) => {
        const clean = term.trim();
        if (!clean) return;
        set((state) => ({
          searchHistory: [
            clean,
            ...state.searchHistory.filter(
              (item) => item.toLowerCase() !== clean.toLowerCase()
            ),
          ].slice(0, 12),
        }));
      },

      removeSearchHistory: (term) =>
        set((state) => ({
          searchHistory: state.searchHistory.filter((item) => item !== term),
        })),

      clearSearchHistory: () => set({ searchHistory: [] }),

      markVideoWatched: (videoId) => {
        const clean = videoId.trim();
        if (!clean) return;
        set((state) => ({
          watchedVideoIds: [
            clean,
            ...state.watchedVideoIds.filter((id) => id !== clean),
          ].slice(0, 200),
        }));
      },

      resetSettings: () =>
        set({
          playbackPreference: "auto",
          customPipedInstance: "",
          sleepFadeOut: true,
          defaultSearchFilter: "music_songs",
          eqPreset: "normal",
        }),

      startSleepTimer: (minutes) => {
        const ms = Math.max(1, minutes) * 60 * 1000;
        set({
          sleepEndTime: Date.now() + ms,
          sleepAfterTrack: false,
          sleepRemainingSec: Math.round(ms / 1000),
        });
      },

      setSleepAfterTrack: () =>
        set({
          sleepEndTime: null,
          sleepAfterTrack: true,
          sleepRemainingSec: 0,
        }),

      cancelSleepTimer: () =>
        set({
          sleepEndTime: null,
          sleepAfterTrack: false,
          sleepRemainingSec: 0,
        }),

      setSleepRemainingSec: (sleepRemainingSec) => set({ sleepRemainingSec }),
      setSleepModalOpen: (isSleepModalOpen) => set({ isSleepModalOpen }),
    }),
    {
      name: "musi-settings-v1",
      partialize: (state) => ({
        playbackPreference: state.playbackPreference,
        customPipedInstance: state.customPipedInstance,
        sleepFadeOut: state.sleepFadeOut,
        defaultSearchFilter: state.defaultSearchFilter,
        eqPreset: state.eqPreset,
        searchHistory: state.searchHistory,
        watchedVideoIds: state.watchedVideoIds,
      }),
    }
  )
);
