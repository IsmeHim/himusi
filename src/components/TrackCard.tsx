"use client";

import { useState } from "react";
import { Check, Heart, ListEnd, ListPlus, Play, Trash2 } from "lucide-react";
import type { Track } from "@/types/music";
import { formatDuration } from "@/lib/piped";
import { usePlayerStore } from "@/store/usePlayerStore";
import { useLibraryStore } from "@/store/useLibraryStore";
import { SoundWave } from "./SoundWave";

interface TrackCardProps {
  track: Track;
  queue?: Track[];
  onRemove?: () => void;
}

export function TrackCard({ track, queue, onRemove }: TrackCardProps) {
  const [justQueued, setJustQueued] = useState(false);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const togglePlay = usePlayerStore((s) => s.togglePlay);

  const favorites = useLibraryStore((s) => s.favorites);
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const openPlaylistModal = useLibraryStore((s) => s.openPlaylistModal);

  const isCurrent = currentTrack?.videoId === track.videoId;
  const favorited = favorites.some((f) => f.videoId === track.videoId);

  const handleCardPlay = () => {
    if (isCurrent) {
      togglePlay();
    } else {
      playTrack(track, queue);
    }
  };

  return (
    <div
      className={`group flex items-center gap-3 p-2.5 pr-3 rounded-3xl border transition-all duration-200 ${
        isCurrent
          ? "bg-[#FFF1EB] dark:bg-[#312B44] border-[#FFB5A7]/60 dark:border-[#C9BDF4]/50 shadow-sm"
          : "bg-[var(--bg-card)] border-[var(--border-soft)] hover:border-[#FFB5A7]/40 dark:hover:border-[#C9BDF4]/35 hover:shadow-sm"
      }`}
    >
      {/* Clickable Cover & Title area */}
      <button
        type="button"
        onClick={handleCardPlay}
        className="flex items-center gap-3.5 flex-1 min-w-0 text-left active:scale-[0.98] transition-transform cursor-pointer"
      >
        <div className="relative w-14 h-14 shrink-0 rounded-2xl overflow-hidden bg-[var(--bg-elevated)] shadow-xs">
          {track.thumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={track.thumbnail}
              alt={track.title}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#FFB5A7] to-[#A8DFCD]">
              <Play className="w-5 h-5 text-white fill-white" />
            </div>
          )}

          {isCurrent && (
            <div className="absolute inset-0 bg-[#3E3338]/40 backdrop-blur-[1px] flex items-center justify-center text-white">
              <SoundWave playing={isPlaying} />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <p
            className={`font-semibold text-sm sm:text-[15px] truncate leading-snug ${
              isCurrent
                ? "text-[#E6745E] dark:text-[#D5C9FA]"
                : "text-[var(--text-primary)]"
            }`}
          >
            {track.title}
          </p>
          <div className="flex items-center gap-1.5 mt-0.5 text-xs text-[var(--text-secondary)]">
            <span className="truncate">{track.author}</span>
            {track.duration > 0 && (
              <>
                <span className="opacity-50">•</span>
                <span className="shrink-0 tabular-nums">
                  {formatDuration(track.duration)}
                </span>
              </>
            )}
          </div>
        </div>
      </button>

      {/* Action Buttons */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            addToQueue(track, true);
            setJustQueued(true);
            setTimeout(() => setJustQueued(false), 1200);
          }}
          aria-label="เพิ่มเข้าคิว Up Next"
          title="เพิ่มเข้าคิว Up Next"
          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
            justQueued
              ? "bg-[#D9F4EA] dark:bg-[#27403B] text-[#45A183] dark:text-[#9FE2CB]"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[#D96953] dark:hover:text-[#D5C9FA]"
          }`}
        >
          {justQueued ? (
            <Check className="w-4 h-4" />
          ) : (
            <ListEnd className="w-4 h-4" />
          )}
        </button>

        <button
          type="button"
          onClick={() => void toggleFavorite(track)}
          aria-label={favorited ? "Remove from favorites" : "Add to favorites"}
          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
            favorited
              ? "bg-[#FFE2EC] dark:bg-[#493244] text-[#EC6B93]"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
          }`}
        >
          <Heart className={`w-4 h-4 ${favorited ? "fill-current" : ""}`} />
        </button>

        <button
          type="button"
          onClick={() => openPlaylistModal(track)}
          aria-label="Add to playlist"
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[#E7F6F0] dark:hover:bg-[#2E3F3D] hover:text-[#4EA88C] dark:hover:text-[#9FE2CB] transition-all active:scale-90 cursor-pointer"
        >
          <ListPlus className="w-4 h-4" />
        </button>

        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label="Remove from playlist"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[#FFE5E5] dark:hover:bg-[#4A2E35] hover:text-[#E56B6F] transition-all active:scale-90 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
