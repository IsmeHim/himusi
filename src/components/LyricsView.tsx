"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, MicVocal, Minus, Plus, RotateCcw } from "lucide-react";
import {
  fetchTrackLyrics,
  getSavedLyricOffset,
  saveLyricOffset,
  type LyricsResult,
} from "@/lib/lyrics";
import type { Track } from "@/types/music";

interface LyricsViewProps {
  track: Track;
  currentTime: number;
  onSeek: (seconds: number) => void;
}

export function LyricsView({ track, currentTime, onSeek }: LyricsViewProps) {
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [offsetSec, setOffsetSec] = useState<number>(0);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLyrics(null);
    setOffsetSec(getSavedLyricOffset(track.videoId));

    fetchTrackLyrics(track.title, track.author, track.duration)
      .then((res) => {
        if (!cancelled) setLyrics(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [track.videoId, track.title, track.author, track.duration]);

  const adjustOffset = (delta: number) => {
    setOffsetSec((prev) => {
      const next = Math.round((prev + delta) * 10) / 10;
      saveLyricOffset(track.videoId, next);
      return next;
    });
  };

  const resetOffset = () => {
    setOffsetSec(0);
    saveLyricOffset(track.videoId, 0);
  };

  const effectiveTime = currentTime + offsetSec + 0.1;

  const activeIndex = useMemo(() => {
    if (!lyrics?.synced || lyrics.synced.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < lyrics.synced.length; i++) {
      if (lyrics.synced[i].time <= effectiveTime) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyrics, effectiveTime]);

  // Scroll ONLY the lyrics container directly (never use scrollIntoView on iOS,
  // because iOS scrolls the entire viewport & pushes the fixed header into the status bar!)
  useEffect(() => {
    const container = scrollContainerRef.current;
    const activeEl = activeLineRef.current;
    if (!container || !activeEl) return;

    const containerRect = container.getBoundingClientRect();
    const elRect = activeEl.getBoundingClientRect();
    const currentScrollTop = container.scrollTop;
    const relativeTop = elRect.top - containerRect.top + currentScrollTop;
    const targetTop = Math.max(
      0,
      relativeTop - container.clientHeight / 2 + elRect.height / 2
    );

    container.scrollTo({
      top: targetTop,
      behavior: "smooth",
    });
  }, [activeIndex]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-[var(--text-secondary)]">
        <Loader2 className="w-6 h-6 animate-spin text-[#FF947E] dark:text-[#C9BDF4]" />
        <p className="text-xs font-semibold">กำลังค้นหาเนื้อเพลง...</p>
      </div>
    );
  }

  if (!lyrics || (!lyrics.synced?.length && !lyrics.plain)) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center px-6">
        <div className="w-12 h-12 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] flex items-center justify-center text-[var(--text-secondary)]">
          <MicVocal className="w-5 h-5" />
        </div>
        <p className="text-sm font-bold text-[var(--text-primary)]">
          ไม่พบเนื้อเพลงสำหรับเพลงนี้
        </p>
        <p className="text-xs text-[var(--text-secondary)]">
          ดึงข้อมูลจากฐานข้อมูล LRCLIB
        </p>
      </div>
    );
  }

  if (lyrics.synced && lyrics.synced.length > 0) {
    return (
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* Sync Offset Fine-Tuner Bar */}
        <div className="flex items-center justify-center gap-1.5 py-1.5 shrink-0">
          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-card)]/90 border border-[var(--border-soft)] text-[11px] font-semibold text-[var(--text-secondary)] shadow-2xs">
            <span className="pr-1">Sync</span>
            <button
              type="button"
              onClick={() => adjustOffset(-0.5)}
              aria-label="Delay lyrics by 0.5 seconds"
              className="w-6 h-6 rounded-full bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="min-w-[42px] text-center tabular-nums font-bold text-[var(--text-primary)]">
              {offsetSec > 0 ? `+${offsetSec.toFixed(1)}s` : `${offsetSec.toFixed(1)}s`}
            </span>
            <button
              type="button"
              onClick={() => adjustOffset(0.5)}
              aria-label="Advance lyrics by 0.5 seconds"
              className="w-6 h-6 rounded-full bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
            {Math.abs(offsetSec) >= 0.1 && (
              <button
                type="button"
                onClick={resetOffset}
                aria-label="Reset lyric offset"
                className="w-6 h-6 rounded-full text-[#E6745E] dark:text-[#C9BDF4] flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Strictly vertical scrollable lyrics container (no horizontal overflow) */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain no-scrollbar py-8 px-2 space-y-3.5 text-center"
        >
          {lyrics.synced.map((line, i) => {
            const isActive = i === activeIndex;
            const isPast = i < activeIndex;
            return (
              <button
                key={`${line.time}-${i}`}
                ref={isActive ? activeLineRef : null}
                type="button"
                onClick={() => onSeek(Math.max(0, line.time - offsetSec))}
                className={`block w-full px-3 py-1 rounded-2xl break-words transition-colors duration-200 cursor-pointer ${
                  isActive
                    ? "text-lg sm:text-xl font-bold text-[#E6745E] dark:text-[#E2D9FF]"
                    : isPast
                    ? "text-sm font-medium text-[var(--text-secondary)]/50 hover:text-[var(--text-primary)]"
                    : "text-sm font-medium text-[var(--text-secondary)]/85 hover:text-[var(--text-primary)]"
                }`}
              >
                {line.text}
              </button>
            );
          })}
          <p className="text-[10px] text-[var(--text-secondary)]/60 pt-6 pb-8">
            แตะที่ท่อนเพลงเพื่อข้าม • กด +/- ด้านบนเพื่อปรับจังหวะให้ตรงเป๊ะ
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain no-scrollbar py-4 px-3 text-center">
      <p className="text-sm leading-relaxed whitespace-pre-line break-words text-[var(--text-primary)]/90">
        {lyrics.plain}
      </p>
      <p className="text-[10px] text-[var(--text-secondary)]/60 pt-6 pb-8">
        Lyrics by LRCLIB (ไม่มีข้อมูลเวลาซิงก์สำหรับเพลงนี้)
      </p>
    </div>
  );
}
