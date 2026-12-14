"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  GripVertical,
  Infinity as InfinityIcon,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { Track } from "@/types/music";
import { searchPiped } from "@/lib/piped";
import { MAX_QUEUE_SIZE, usePlayerStore } from "@/store/usePlayerStore";
import { useLibraryStore } from "@/store/useLibraryStore";
import { SoundWave } from "./SoundWave";

interface UpNextQueueProps {
  queue: Track[];
  currentTrack: Track;
  isPlaying: boolean;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onRemove: (index: number) => void;
  onClearUpcoming: () => void;
}

const SWIPE_DELETE_THRESHOLD = -80;

export function UpNextQueue({
  queue,
  currentTrack,
  isPlaying,
  onPlayTrack,
  onReorder,
  onRemove,
  onClearUpcoming,
}: UpNextQueueProps) {
  const isAutoFillingQueue = usePlayerStore((s) => s.isAutoFillingQueue);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const favorites = useLibraryStore((s) => s.favorites);

  // Quick Add to Up Next inline panel
  const [showPicker, setShowPicker] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searching, setSearching] = useState(false);
  const [addedId, setAddedId] = useState<string | null>(null);

  const handleQuickSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    try {
      const { tracks } = await searchPiped(q, "music_songs");
      setSearchResults(tracks.slice(0, 8));
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handlePickTrack = (t: Track) => {
    addToQueue(t, true);
    setAddedId(t.videoId);
    setTimeout(() => setAddedId(null), 1000);
  };

  // Rock-solid window-level drag state (commits reorder on release so DOM never unmounts mid-drag!)
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState<number>(0);

  const dragStartYRef = useRef<number>(0);
  const dragFromRef = useRef<number | null>(null);
  const dragOverRef = useRef<number | null>(null);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Swipe-left-to-remove state
  const [swipingIdx, setSwipingIdx] = useState<number | null>(null);
  const [swipeOffsetX, setSwipeOffsetX] = useState<number>(0);
  const touchStartRef = useRef<{ x: number; y: number; locked: boolean | null }>({
    x: 0,
    y: 0,
    locked: null,
  });

  // Global window listeners while dragging: guarantees release ALWAYS fires and card NEVER gets stuck!
  useEffect(() => {
    if (dragFromIdx === null) return;

    const handleMove = (e: PointerEvent) => {
      e.preventDefault();
      const dy = e.clientY - dragStartYRef.current;
      setDragOffsetY(dy);

      // Compute exact target index by comparing pointer Y against row midpoints
      let target = dragFromRef.current ?? 0;
      for (let i = 0; i < queue.length; i++) {
        const el = rowRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (e.clientY > midY) {
          target = i;
        }
      }
      // If pointer is above first row's midpoint, snap to 0
      const firstEl = rowRefs.current[0];
      if (firstEl) {
        const firstRect = firstEl.getBoundingClientRect();
        if (e.clientY <= firstRect.top + firstRect.height / 2) {
          target = 0;
        }
      }

      if (dragOverRef.current !== target) {
        dragOverRef.current = target;
        setDragOverIdx(target);
      }
    };

    const handleEnd = () => {
      const from = dragFromRef.current;
      const to = dragOverRef.current;
      dragFromRef.current = null;
      dragOverRef.current = null;
      setDragFromIdx(null);
      setDragOverIdx(null);
      setDragOffsetY(0);

      if (from !== null && to !== null && from !== to) {
        onReorder(from, to);
      }
    };

    window.addEventListener("pointermove", handleMove, { passive: false });
    window.addEventListener("pointerup", handleEnd);
    window.addEventListener("pointercancel", handleEnd);
    window.addEventListener("blur", handleEnd);

    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleEnd);
      window.removeEventListener("pointercancel", handleEnd);
      window.removeEventListener("blur", handleEnd);
    };
  }, [dragFromIdx, queue.length, onReorder]);

  const startDrag = (e: React.PointerEvent<HTMLDivElement>, idx: number) => {
    e.preventDefault();
    e.stopPropagation();
    dragStartYRef.current = e.clientY;
    dragFromRef.current = idx;
    dragOverRef.current = idx;
    setDragFromIdx(idx);
    setDragOverIdx(idx);
    setDragOffsetY(0);
    setSwipingIdx(null);
    setSwipeOffsetX(0);
  };

  const handleTouchStart = (
    e: React.TouchEvent<HTMLDivElement>,
    idx: number
  ) => {
    if (dragFromRef.current !== null) return;
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, locked: null };
    setSwipingIdx(idx);
    setSwipeOffsetX(0);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>, idx: number) => {
    if (dragFromRef.current !== null || swipingIdx !== idx) return;
    const touch = e.touches[0];
    if (!touch) return;

    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;

    if (touchStartRef.current.locked === null) {
      if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
        touchStartRef.current.locked = Math.abs(dx) > Math.abs(dy) * 1.2 && dx < 0;
      }
    }

    if (touchStartRef.current.locked) {
      const clamped = Math.max(-120, Math.min(0, dx));
      setSwipeOffsetX(clamped);
    }
  };

  const handleTouchEnd = (idx: number) => {
    if (swipingIdx !== idx) return;
    if (touchStartRef.current.locked && swipeOffsetX <= SWIPE_DELETE_THRESHOLD) {
      onRemove(idx);
    }
    setSwipingIdx(null);
    setSwipeOffsetX(0);
    touchStartRef.current.locked = null;
  };

  return (
    <div
      className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain no-scrollbar space-y-2 py-2 select-none"
      style={{ WebkitUserSelect: "none", WebkitTouchCallout: "none" }}
    >
      <div className="flex items-center justify-between gap-2 mb-3 px-1">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-sm font-bold text-[var(--text-secondary)]">
            Up Next ({queue.length}/{MAX_QUEUE_SIZE})
          </h3>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E8F8F2] dark:bg-[#243937] text-[#459D80] dark:text-[#9FE2CB] text-[10px] font-bold">
            {isAutoFillingQueue ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <InfinityIcon className="w-3 h-3" />
            )}
            <span>{isAutoFillingQueue ? "กำลังเติม..." : "Auto"}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowPicker((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold active:scale-95 transition-all cursor-pointer ${
              showPicker
                ? "bg-[#FFE5DD] dark:bg-[#3A3352] text-[#D96953] dark:text-[#E0D6FF]"
                : "bg-[var(--bg-card)] border border-[var(--border-soft)] text-[var(--text-primary)]"
            }`}
          >
            <Plus className="w-3 h-3" />
            <span>เพิ่มเพลง</span>
          </button>

          {queue.length > 1 && (
            <button
              type="button"
              onClick={onClearUpcoming}
              className="text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[#D95B66] active:scale-95 transition-all cursor-pointer"
            >
              ล้างคิว
            </button>
          )}
        </div>
      </div>

      {/* Inline Quick Add Song to Up Next */}
      {showPicker && (
        <div className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] p-3 mb-3 space-y-2.5">
          <form onSubmit={handleQuickSearch} className="flex gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาเพลงเพื่อเพิ่มเข้าคิว..."
                className="w-full rounded-full bg-[var(--bg-elevated)] pl-8 pr-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none focus:ring-2 focus:ring-[#FFB5A7] dark:focus:ring-[#C9BDF4]"
              />
            </div>
            <button
              type="submit"
              disabled={!searchQuery.trim() || searching}
              className="px-3.5 py-2 rounded-full bg-gradient-to-r from-[#FF9E8A] to-[#F5A9C1] dark:from-[#C9BDF4] dark:to-[#9FE2CB] text-white dark:text-[#1E1C26] text-xs font-bold disabled:opacity-45 active:scale-95 transition-transform cursor-pointer"
            >
              {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "หา"}
            </button>
          </form>

          <div className="max-h-44 overflow-y-auto overflow-x-hidden no-scrollbar space-y-1.5">
            {(searchResults.length > 0 ? searchResults : favorites.slice(0, 6)).map(
              (item) => {
                const isAdded = addedId === item.videoId;
                return (
                  <button
                    key={item.videoId}
                    type="button"
                    onClick={() => handlePickTrack(item)}
                    className="w-full flex items-center gap-2.5 p-2 rounded-2xl bg-[var(--bg-elevated)]/65 hover:bg-[var(--bg-elevated)] text-left active:scale-[0.98] transition-all cursor-pointer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      className="w-8 h-8 rounded-xl object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold truncate text-[var(--text-primary)]">
                        {item.title}
                      </p>
                      <p className="text-[10px] truncate text-[var(--text-secondary)]">
                        {item.author}
                      </p>
                    </div>
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        isAdded
                          ? "bg-[#D9F4EA] dark:bg-[#27403B] text-[#45A183] dark:text-[#9FE2CB]"
                          : "bg-[var(--bg-card)] text-[var(--text-primary)]"
                      }`}
                    >
                      {isAdded ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                    </span>
                  </button>
                );
              }
            )}
            {searchResults.length === 0 && favorites.length === 0 && (
              <p className="text-[11px] text-center text-[var(--text-secondary)] py-3">
                พิมพ์ชื่อเพลงด้านบนเพื่อค้นหาและเพิ่มเข้าคิวได้เลย
              </p>
            )}
          </div>
        </div>
      )}

      {queue.map((item, idx) => {
        const active = item.videoId === currentTrack.videoId;
        const isDragging = dragFromIdx === idx;
        const isDropTarget =
          dragFromIdx !== null && dragOverIdx === idx && dragFromIdx !== idx;
        const dropAbove = isDropTarget && dragFromIdx > idx;
        const dropBelow = isDropTarget && dragFromIdx < idx;
        const isSwiping = swipingIdx === idx && swipeOffsetX < 0;
        const willDelete = isSwiping && swipeOffsetX <= SWIPE_DELETE_THRESHOLD;

        return (
          <div
            key={`${item.videoId}-${idx}`}
            ref={(el) => {
              rowRefs.current[idx] = el;
            }}
            className="relative"
          >
            {/* Drop target indicator line (above) */}
            {dropAbove && (
              <div className="h-1 mx-4 mb-1.5 rounded-full bg-gradient-to-r from-[#FF9E8A] via-[#F5A9C1] to-[#8DD7BE]" />
            )}

            <div
              className={`relative rounded-3xl overflow-hidden ${
                isDragging ? "z-30" : "z-10"
              }`}
              style={
                isDragging
                  ? {
                      transform: `translate3d(0, ${dragOffsetY}px, 0)`,
                      opacity: 0.96,
                    }
                  : undefined
              }
            >
              {/* Swipe-Left Delete Reveal Background */}
              {!isDragging && (
                <div
                  className={`absolute inset-0 rounded-3xl flex items-center justify-end pr-5 gap-1.5 transition-colors ${
                    willDelete
                      ? "bg-[#E55B65] text-white"
                      : "bg-[#FFE2E5] dark:bg-[#522B34] text-[#D95B66] dark:text-[#FFB3BC]"
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  <span className="text-xs font-bold">เอาออก</span>
                </div>
              )}

              {/* Foreground Card */}
              <div
                onTouchStart={(e) => handleTouchStart(e, idx)}
                onTouchMove={(e) => handleTouchMove(e, idx)}
                onTouchEnd={() => handleTouchEnd(idx)}
                onTouchCancel={() => handleTouchEnd(idx)}
                style={{
                  transform: isSwiping
                    ? `translate3d(${swipeOffsetX}px, 0, 0)`
                    : undefined,
                  transition:
                    isSwiping || isDragging ? "none" : "transform 200ms ease",
                }}
                className={`relative flex items-center gap-2.5 p-2.5 rounded-3xl border ${
                  isDragging
                    ? "bg-[#FFF1EB] dark:bg-[#3A3252] border-[#FF947E] dark:border-[#C9BDF4] shadow-xl"
                    : active
                    ? "bg-[#FFF1EB] dark:bg-[#312B44] border-[#FFB5A7] dark:border-[#C9BDF4]"
                    : "bg-[var(--bg-card)] border-[var(--border-soft)]"
                }`}
              >
                {/* Touch-native Drag Handle */}
                <div
                  onPointerDown={(e) => startDrag(e, idx)}
                  title="กดค้างแล้วลากเพื่อสลับลำดับ"
                  className="touch-none p-2 -ml-1 rounded-xl text-[var(--text-secondary)]/70 hover:text-[var(--text-primary)] cursor-grab active:cursor-grabbing shrink-0"
                >
                  <GripVertical className="w-4 h-4" />
                </div>

                {/* Track Info */}
                <button
                  type="button"
                  onClick={() => onPlayTrack(item, queue)}
                  className="flex items-center gap-2.5 flex-1 min-w-0 text-left active:scale-[0.98] transition-transform cursor-pointer"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.thumbnail}
                    alt={item.title}
                    draggable={false}
                    className="w-10 h-10 rounded-2xl object-cover shrink-0 pointer-events-none"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs sm:text-sm font-semibold truncate text-[var(--text-primary)]">
                      {item.title}
                    </p>
                    <p className="text-[11px] truncate text-[var(--text-secondary)]">
                      {item.author}
                    </p>
                  </div>
                </button>

                {active && (
                  <SoundWave
                    playing={isPlaying}
                    className="text-[#FF947E] dark:text-[#C9BDF4] shrink-0"
                  />
                )}

                {/* Quick Remove Button */}
                <button
                  type="button"
                  onClick={() => onRemove(idx)}
                  aria-label="เอาออกจากคิว"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[#FFE6E6] dark:hover:bg-[#492C33] hover:text-[#D95B66] active:scale-90 transition-all cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Drop target indicator line (below) */}
            {dropBelow && (
              <div className="h-1 mx-4 mt-1.5 rounded-full bg-gradient-to-r from-[#FF9E8A] via-[#F5A9C1] to-[#8DD7BE]" />
            )}
          </div>
        );
      })}

      <p className="text-[10px] text-center text-[var(--text-secondary)]/65 pt-2 pb-4">
        กดจุดด้านซ้ายค้างแล้วลากเพื่อสลับ • ปัดซ้ายเพื่อเอาออกจากคิว
      </p>
    </div>
  );
}
