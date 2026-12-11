"use client";

import { useRef, useState } from "react";
import { GripVertical, Trash2, X } from "lucide-react";
import type { Track } from "@/types/music";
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

const ROW_STEP_PX = 64;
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
  // Pointer drag-to-reorder state (works natively on iPhone touch & desktop mouse)
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState<number>(0);
  const dragStartYRef = useRef<number>(0);
  const draggingIdxRef = useRef<number | null>(null);

  // Swipe-left-to-remove state
  const [swipingIdx, setSwipingIdx] = useState<number | null>(null);
  const [swipeOffsetX, setSwipeOffsetX] = useState<number>(0);
  const touchStartRef = useRef<{ x: number; y: number; locked: boolean | null }>({
    x: 0,
    y: 0,
    locked: null,
  });

  const handleDragPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    idx: number
  ) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingIdxRef.current = idx;
    dragStartYRef.current = e.clientY;
    setDraggingIdx(idx);
    setDragOffsetY(0);
    setSwipingIdx(null);
    setSwipeOffsetX(0);
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const curIdx = draggingIdxRef.current;
    if (curIdx === null) return;
    e.preventDefault();

    let dy = e.clientY - dragStartYRef.current;

    // Step up
    if (dy < -ROW_STEP_PX * 0.72 && curIdx > 0) {
      onReorder(curIdx, curIdx - 1);
      draggingIdxRef.current = curIdx - 1;
      setDraggingIdx(curIdx - 1);
      dragStartYRef.current -= ROW_STEP_PX;
      dy = e.clientY - dragStartYRef.current;
    }
    // Step down
    else if (dy > ROW_STEP_PX * 0.72 && curIdx < queue.length - 1) {
      onReorder(curIdx, curIdx + 1);
      draggingIdxRef.current = curIdx + 1;
      setDraggingIdx(curIdx + 1);
      dragStartYRef.current += ROW_STEP_PX;
      dy = e.clientY - dragStartYRef.current;
    }

    setDragOffsetY(dy);
  };

  const handleDragPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingIdxRef.current === null) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    draggingIdxRef.current = null;
    setDraggingIdx(null);
    setDragOffsetY(0);
  };

  const handleTouchStart = (
    e: React.TouchEvent<HTMLDivElement>,
    idx: number
  ) => {
    if (draggingIdxRef.current !== null) return;
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, locked: null };
    setSwipingIdx(idx);
    setSwipeOffsetX(0);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>, idx: number) => {
    if (draggingIdxRef.current !== null || swipingIdx !== idx) return;
    const touch = e.touches[0];
    if (!touch) return;

    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;

    if (touchStartRef.current.locked === null) {
      if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
        touchStartRef.current.locked = Math.abs(dx) > Math.abs(dy) * 1.15 && dx < 0;
      }
    }

    if (touchStartRef.current.locked) {
      const clamped = Math.max(-130, Math.min(0, dx));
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
      className="flex-1 overflow-y-auto no-scrollbar space-y-2 py-2 select-none"
      style={{ WebkitUserSelect: "none", WebkitTouchCallout: "none" }}
    >
      <div className="flex items-center justify-between mb-3 px-1">
        <h3 className="text-sm font-bold text-[var(--text-secondary)]">
          Up Next ({queue.length})
        </h3>
        {queue.length > 1 && (
          <button
            type="button"
            onClick={onClearUpcoming}
            className="text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[#D95B66] active:scale-95 transition-all cursor-pointer"
          >
            ล้างคิวถัดไป
          </button>
        )}
      </div>

      {queue.map((item, idx) => {
        const active = item.videoId === currentTrack.videoId;
        const isDragging = draggingIdx === idx;
        const isSwiping = swipingIdx === idx && swipeOffsetX < 0;
        const willDelete = isSwiping && swipeOffsetX <= SWIPE_DELETE_THRESHOLD;

        return (
          <div
            key={`${item.videoId}-${idx}`}
            className={`relative rounded-3xl overflow-hidden ${
              isDragging ? "z-30 overflow-visible" : "z-10"
            }`}
            style={
              isDragging
                ? {
                    transform: `translate3d(0, ${dragOffsetY}px, 0) scale(1.03)`,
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
                transform: isSwiping ? `translate3d(${swipeOffsetX}px, 0, 0)` : undefined,
                transition: isSwiping || isDragging ? "none" : "transform 200ms ease",
              }}
              className={`relative flex items-center gap-2.5 p-2.5 rounded-3xl border ${
                isDragging
                  ? "bg-[#FFF1EB] dark:bg-[#3A3252] border-[#FF947E] dark:border-[#C9BDF4] shadow-xl"
                  : active
                  ? "bg-[#FFF1EB] dark:bg-[#312B44] border-[#FFB5A7] dark:border-[#C9BDF4]"
                  : "bg-[var(--bg-card)] border-[var(--border-soft)]"
              }`}
            >
              {/* Touch-native Drag Handle (touch-none so iPhone drags smoothly without scrolling) */}
              <div
                onPointerDown={(e) => handleDragPointerDown(e, idx)}
                onPointerMove={handleDragPointerMove}
                onPointerUp={handleDragPointerEnd}
                onPointerCancel={handleDragPointerEnd}
                title="กดค้างแล้วลากเพื่อสลับลำดับ"
                className="touch-none p-1.5 -ml-0.5 rounded-xl text-[var(--text-secondary)]/70 hover:text-[var(--text-primary)] cursor-grab active:cursor-grabbing shrink-0"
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
        );
      })}

      <p className="text-[10px] text-center text-[var(--text-secondary)]/65 pt-2">
        ลากที่จุดด้านซ้ายเพื่อสลับลำดับ • ปัดซ้ายเพื่อเอาออกจากคิว
      </p>
    </div>
  );
}
