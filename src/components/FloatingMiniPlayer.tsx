"use client";

import { Loader2, Pause, Play, SkipForward } from "lucide-react";
import { usePlayerStore } from "@/store/usePlayerStore";
import { SoundWave } from "./SoundWave";

export function FloatingMiniPlayer() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isLoadingStream = usePlayerStore((s) => s.isLoadingStream);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const playNext = usePlayerStore((s) => s.playNext);
  const setFullPlayerOpen = usePlayerStore((s) => s.setFullPlayerOpen);

  if (!currentTrack) return null;

  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div className="fixed left-0 right-0 bottom-[calc(5.1rem+env(safe-area-inset-bottom,0px))] z-40 px-3 sm:px-4 pointer-events-none">
      <div className="max-w-lg mx-auto pointer-events-auto">
        <div className="relative overflow-hidden rounded-full bg-[var(--bg-card)]/95 backdrop-blur-xl border border-[#FFB5A7]/40 dark:border-[#C9BDF4]/35 shadow-[0_12px_32px_rgba(62,51,56,0.14)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)] p-2 pr-2.5 flex items-center gap-3">
          {/* Subtle top progress bar */}
          <div className="absolute bottom-0 left-5 right-5 h-[3px] rounded-full bg-[var(--bg-elevated)] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FF9E8A] via-[#F5A9C1] to-[#8DD7BE] transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Expandable Area (Vinyl + Info) */}
          <button
            type="button"
            onClick={() => setFullPlayerOpen(true)}
            className="flex items-center gap-3 flex-1 min-w-0 text-left active:scale-[0.98] transition-transform cursor-pointer"
          >
            {/* Mini Spinning Vinyl */}
            <div className="relative w-11 h-11 shrink-0 rounded-full overflow-hidden ring-2 ring-[#FFB5A7]/50 dark:ring-[#C9BDF4]/50 shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={currentTrack.thumbnail}
                alt={currentTrack.title}
                className={`w-full h-full object-cover ${
                  isPlaying ? "animate-vinyl" : "animate-vinyl-paused"
                }`}
              />
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-2.5 h-2.5 rounded-full bg-[var(--bg-card)] ring-1 ring-black/10" />
              </div>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                  {currentTrack.title}
                </p>
                {isPlaying && !isLoadingStream && (
                  <SoundWave
                    playing
                    className="text-[#FF947E] dark:text-[#C9BDF4] shrink-0 h-3"
                  />
                )}
              </div>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {isLoadingStream ? "Connecting stream..." : currentTrack.author}
              </p>
            </div>
          </button>

          {/* Mini Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="w-10 h-10 rounded-full bg-gradient-to-br from-[#FF9E8A] to-[#F5A9C1] dark:from-[#C9BDF4] dark:to-[#9FE2CB] text-white dark:text-[#1E1C26] flex items-center justify-center shadow-sm active:scale-90 transition-transform cursor-pointer"
            >
              {isLoadingStream ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current translate-x-[1px]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => playNext(false)}
              aria-label="Next track"
              className="w-9 h-9 rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)] flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
