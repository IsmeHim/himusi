"use client";

import { useState } from "react";
import { Check, ListMusic, Plus, X } from "lucide-react";
import { useLibraryStore } from "@/store/useLibraryStore";

export function AddToPlaylistModal() {
  const track = useLibraryStore((s) => s.trackForPlaylistModal);
  const playlists = useLibraryStore((s) => s.playlists);
  const closePlaylistModal = useLibraryStore((s) => s.closePlaylistModal);
  const addTrackToPlaylist = useLibraryStore((s) => s.addTrackToPlaylist);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);

  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [addedId, setAddedId] = useState<string | null>(null);

  if (!track) return null;

  const handleAdd = async (playlistId: string) => {
    const ok = await addTrackToPlaylist(playlistId, track);
    if (ok) {
      setAddedId(playlistId);
      setTimeout(() => {
        setAddedId(null);
        closePlaylistModal();
      }, 550);
    }
  };

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || creating) return;
    setCreating(true);
    const created = await createPlaylist(newName.trim());
    if (created?._id) {
      await addTrackToPlaylist(created._id, track);
      setNewName("");
      closePlaylistModal();
    }
    setCreating(false);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-xs p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
      onClick={closePlaylistModal}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="min-w-0 pr-3">
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              Add to Playlist
            </h3>
            <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
              {track.title}
            </p>
          </div>
          <button
            type="button"
            onClick={closePlaylistModal}
            aria-label="Close modal"
            className="w-9 h-9 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] active:scale-90 transition-transform cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Create Playlist */}
        <form onSubmit={handleQuickCreate} className="flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New cozy playlist name..."
            className="flex-1 rounded-full bg-[var(--bg-elevated)] px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none focus:ring-2 focus:ring-[#FFB5A7] dark:focus:ring-[#C9BDF4]"
          />
          <button
            type="submit"
            disabled={!newName.trim() || creating}
            className="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#FF9E8A] to-[#F5A9C1] dark:from-[#C9BDF4] dark:to-[#9FE2CB] text-white dark:text-[#1E1C26] text-sm font-bold flex items-center gap-1 disabled:opacity-50 active:scale-95 transition-transform cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create</span>
          </button>
        </form>

        {/* Existing Playlists */}
        <div className="max-h-60 overflow-y-auto no-scrollbar space-y-2">
          {playlists.length === 0 ? (
            <p className="text-center text-xs text-[var(--text-secondary)] py-6">
              No playlists yet — create your first one above!
            </p>
          ) : (
            playlists.map((pl) => {
              const alreadyIn = pl.tracks.some((t) => t.videoId === track.videoId);
              const justAdded = addedId === pl._id;

              return (
                <button
                  key={pl._id}
                  type="button"
                  onClick={() => void handleAdd(pl._id)}
                  className="w-full flex items-center justify-between p-3 rounded-2xl bg-[var(--bg-elevated)]/70 hover:bg-[var(--bg-elevated)] transition-all active:scale-[0.98] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#FFB5A7] to-[#A8DFCD] flex items-center justify-center text-white shrink-0">
                      <ListMusic className="w-4 h-4" />
                    </div>
                    <div className="text-left min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {pl.name}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {pl.tracks.length} {pl.tracks.length === 1 ? "song" : "songs"}
                      </p>
                    </div>
                  </div>

                  {alreadyIn || justAdded ? (
                    <span className="w-8 h-8 rounded-full bg-[#D9F4EA] dark:bg-[#27403B] text-[#45A183] dark:text-[#9FE2CB] flex items-center justify-center">
                      <Check className="w-4 h-4" />
                    </span>
                  ) : (
                    <span className="w-8 h-8 rounded-full bg-[var(--bg-card)] text-[var(--text-secondary)] flex items-center justify-center">
                      <Plus className="w-4 h-4" />
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
