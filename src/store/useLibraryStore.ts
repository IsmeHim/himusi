"use client";

import { create } from "zustand";
import type {
  FavoriteTrackDoc,
  PlayHistoryDoc,
  PlaylistDoc,
  Track,
} from "@/types/music";

interface LibraryState {
  favorites: FavoriteTrackDoc[];
  playlists: PlaylistDoc[];
  recentTracks: PlayHistoryDoc[];
  topTracks: PlayHistoryDoc[];
  loadingFavorites: boolean;
  loadingPlaylists: boolean;
  dbError: string | null;
  trackForPlaylistModal: Track | null;

  fetchFavorites: () => Promise<void>;
  fetchPlaylists: () => Promise<void>;
  fetchHistory: () => Promise<void>;
  recordPlay: (track: Track) => Promise<void>;
  isFavorite: (videoId: string) => boolean;
  toggleFavorite: (track: Track) => Promise<void>;
  createPlaylist: (name: string, description?: string, coverColor?: string) => Promise<PlaylistDoc | null>;
  importPlaylist: (name: string, tracks: Track[], coverColor?: string) => Promise<PlaylistDoc | null>;
  deletePlaylist: (id: string) => Promise<boolean>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<boolean>;
  removeTrackFromPlaylist: (playlistId: string, videoId: string) => Promise<boolean>;
  openPlaylistModal: (track: Track) => void;
  closePlaylistModal: () => void;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  favorites: [],
  playlists: [],
  recentTracks: [],
  topTracks: [],
  loadingFavorites: false,
  loadingPlaylists: false,
  dbError: null,
  trackForPlaylistModal: null,

  fetchFavorites: async () => {
    set({ loadingFavorites: true });
    try {
      const res = await fetch("/api/favorites", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load favorites");
      }
      set({ favorites: data.favorites || [], dbError: null });
    } catch (error) {
      set({
        dbError: error instanceof Error ? error.message : "Database connection error",
      });
    } finally {
      set({ loadingFavorites: false });
    }
  },

  fetchPlaylists: async () => {
    set({ loadingPlaylists: true });
    try {
      const res = await fetch("/api/playlists", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load playlists");
      }
      set({ playlists: data.playlists || [], dbError: null });
    } catch (error) {
      set({
        dbError: error instanceof Error ? error.message : "Database connection error",
      });
    } finally {
      set({ loadingPlaylists: false });
    }
  },

  fetchHistory: async () => {
    try {
      const res = await fetch("/api/history", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      set({
        recentTracks: data.recent || [],
        topTracks: data.top || [],
      });
    } catch {
      // ignore non-fatal history load error
    }
  },

  recordPlay: async (track) => {
    try {
      const res = await fetch("/api/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: track.videoId,
          title: track.title,
          author: track.author,
          thumbnail: track.thumbnail,
          duration: track.duration,
        }),
      });
      if (res.ok) {
        void get().fetchHistory();
      }
    } catch {
      // ignore
    }
  },

  isFavorite: (videoId) => {
    return get().favorites.some((f) => f.videoId === videoId);
  },

  toggleFavorite: async (track) => {
    const exists = get().isFavorite(track.videoId);
    if (exists) {
      // Optimistic removal
      const prev = get().favorites;
      set({ favorites: prev.filter((f) => f.videoId !== track.videoId) });
      try {
        const res = await fetch(`/api/favorites/${encodeURIComponent(track.videoId)}`, {
          method: "DELETE",
        });
        if (!res.ok) {
          set({ favorites: prev });
        }
      } catch {
        set({ favorites: prev });
      }
    } else {
      // Optimistic add
      const prev = get().favorites;
      const optimistic: FavoriteTrackDoc = {
        videoId: track.videoId,
        title: track.title,
        author: track.author,
        thumbnail: track.thumbnail,
        duration: track.duration,
      };
      set({ favorites: [optimistic, ...prev] });
      try {
        const res = await fetch("/api/favorites", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(optimistic),
        });
        const data = await res.json();
        if (!res.ok) {
          set({ favorites: prev, dbError: data.error || "Failed to save favorite" });
        } else if (data.favorite) {
          set({
            favorites: [
              data.favorite,
              ...prev.filter((f) => f.videoId !== track.videoId),
            ],
            dbError: null,
          });
        }
      } catch {
        set({ favorites: prev });
      }
    }
  },

  createPlaylist: async (name, description = "", coverColor) => {
    try {
      const res = await fetch("/api/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, coverColor }),
      });
      const data = await res.json();
      if (!res.ok || !data.playlist) {
        set({ dbError: data.error || "Failed to create playlist" });
        return null;
      }
      set((state) => ({
        playlists: [data.playlist, ...state.playlists],
        dbError: null,
      }));
      return data.playlist as PlaylistDoc;
    } catch {
      return null;
    }
  },

  importPlaylist: async (name, tracks, coverColor = "mint") => {
    try {
      const res = await fetch("/api/playlists/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, tracks, coverColor }),
      });
      const data = await res.json();
      if (!res.ok || !data.playlist) {
        set({ dbError: data.error || "Failed to import playlist" });
        return null;
      }
      set((state) => ({
        playlists: [data.playlist, ...state.playlists],
        dbError: null,
      }));
      return data.playlist as PlaylistDoc;
    } catch {
      return null;
    }
  },

  deletePlaylist: async (id) => {
    const prev = get().playlists;
    set({ playlists: prev.filter((p) => p._id !== id) });
    try {
      const res = await fetch(`/api/playlists/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        set({ playlists: prev });
        return false;
      }
      return true;
    } catch {
      set({ playlists: prev });
      return false;
    }
  },

  addTrackToPlaylist: async (playlistId, track) => {
    try {
      const res = await fetch(`/api/playlists/${encodeURIComponent(playlistId)}/tracks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: track.videoId,
          title: track.title,
          author: track.author,
          thumbnail: track.thumbnail,
          duration: track.duration,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.playlist) return false;
      set((state) => ({
        playlists: state.playlists.map((p) =>
          p._id === playlistId ? data.playlist : p
        ),
      }));
      return true;
    } catch {
      return false;
    }
  },

  removeTrackFromPlaylist: async (playlistId, videoId) => {
    try {
      const res = await fetch(
        `/api/playlists/${encodeURIComponent(playlistId)}/tracks?videoId=${encodeURIComponent(videoId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok || !data.playlist) return false;
      set((state) => ({
        playlists: state.playlists.map((p) =>
          p._id === playlistId ? data.playlist : p
        ),
      }));
      return true;
    } catch {
      return false;
    }
  },

  openPlaylistModal: (track) => set({ trackForPlaylistModal: track }),
  closePlaylistModal: () => set({ trackForPlaylistModal: null }),
}));
