"use client";

import { useState } from "react";
import {
  AudioLines,
  ChevronDown,
  ChevronUp,
  CloudRain,
  GripVertical,
  Heart,
  ListMusic,
  ListPlus,
  Loader2,
  MicVocal,
  MoonStar,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  AlertCircle,
  X,
} from "lucide-react";
import { usePlayerStore } from "@/store/usePlayerStore";
import { useLibraryStore } from "@/store/useLibraryStore";
import { useSettingsStore, type EqPreset } from "@/store/useSettingsStore";
import { useAmbientStore } from "@/store/useAmbientStore";
import { formatDuration } from "@/lib/piped";
import { SoundWave } from "./SoundWave";
import { LyricsView } from "./LyricsView";

export function FullScreenPlayer() {
  const [activeTab, setActiveTab] = useState<"cover" | "lyrics" | "queue">("cover");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const isOpen = usePlayerStore((s) => s.isFullPlayerOpen);
  const setFullPlayerOpen = usePlayerStore((s) => s.setFullPlayerOpen);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const queue = usePlayerStore((s) => s.queue);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isLoadingStream = usePlayerStore((s) => s.isLoadingStream);
  const error = usePlayerStore((s) => s.error);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const volume = usePlayerStore((s) => s.volume);
  const isShuffle = usePlayerStore((s) => s.isShuffle);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const activeInstance = usePlayerStore((s) => s.activeInstance);

  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const playNext = usePlayerStore((s) => s.playNext);
  const playPrevious = usePlayerStore((s) => s.playPrevious);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const reorderQueue = usePlayerStore((s) => s.reorderQueue);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const clearUpcomingQueue = usePlayerStore((s) => s.clearUpcomingQueue);
  const seekTo = usePlayerStore((s) => s.seekTo);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);

  const favorites = useLibraryStore((s) => s.favorites);
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const openPlaylistModal = useLibraryStore((s) => s.openPlaylistModal);

  const sleepEndTime = useSettingsStore((s) => s.sleepEndTime);
  const sleepAfterTrack = useSettingsStore((s) => s.sleepAfterTrack);
  const sleepRemainingSec = useSettingsStore((s) => s.sleepRemainingSec);
  const setSleepModalOpen = useSettingsStore((s) => s.setSleepModalOpen);
  const eqPreset = useSettingsStore((s) => s.eqPreset);
  const setEqPreset = useSettingsStore((s) => s.setEqPreset);
  const playbackMode = usePlayerStore((s) => s.playbackMode);

  const cycleEqPreset = () => {
    const order: EqPreset[] = ["normal", "bass", "warm", "vocal"];
    const next = order[(order.indexOf(eqPreset) + 1) % order.length];
    setEqPreset(next);
  };

  const eqLabel: Record<EqPreset, string> = {
    normal: "EQ",
    bass: "Bass+",
    warm: "Warm",
    vocal: "Vocal",
  };

  const ambientVolumes = useAmbientStore((s) => s.volumes);
  const setAmbientOpen = useAmbientStore((s) => s.setOpen);
  const hasAmbient = Object.values(ambientVolumes).some((v) => v > 0);

  const hasSleepTimer = Boolean(sleepEndTime) || sleepAfterTrack;

  if (!isOpen || !currentTrack) return null;

  const favorited = favorites.some((f) => f.videoId === currentTrack.videoId);
  const safeDuration = duration > 0 ? duration : currentTrack.duration || 0;
  const progressPct =
    safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[var(--bg-main)] pt-safe pb-safe overflow-hidden animate-in fade-in slide-in-from-bottom-6 duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Full screen music player"
    >
      {/* Cozy Soft Pastel Ambient Glow */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#FFB5A7]/30 dark:bg-[#C9BDF4]/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-[#A8DFCD]/35 dark:bg-[#9FE2CB]/15 blur-3xl" />

      <div className="relative z-10 flex flex-col h-full max-w-md mx-auto w-full px-6 py-4">
        {/* Top Bar */}
        <div className="flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={() => setFullPlayerOpen(false)}
            aria-label="Minimize player"
            className="w-11 h-11 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] flex items-center justify-center text-[var(--text-primary)] shadow-xs active:scale-90 transition-transform cursor-pointer"
          >
            <ChevronDown className="w-5 h-5" />
          </button>

          <div className="flex flex-col items-center">
            <span className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)]">
              Now Playing
            </span>
            {activeInstance && (
              <span className="inline-flex items-center gap-1 text-[10px] text-[#63B097] dark:text-[#9FE2CB] mt-0.5">
                <Radio className="w-3 h-3" />
                {activeInstance.replace("https://", "")}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAmbientOpen(true)}
              aria-label="Ambient Sound Mixer"
              className={`w-10 h-10 rounded-full border flex items-center justify-center shadow-xs active:scale-90 transition-all cursor-pointer ${
                hasAmbient
                  ? "bg-[#E2F5EE] dark:bg-[#253C39] border-[#8DD7BE] text-[#459D80] dark:text-[#9FE2CB]"
                  : "bg-[var(--bg-card)] border-[var(--border-soft)] text-[var(--text-primary)]"
              }`}
            >
              <CloudRain className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setSleepModalOpen(true)}
              aria-label="Sleep Timer"
              className={`h-10 rounded-full border flex items-center justify-center gap-1 shadow-xs active:scale-90 transition-all cursor-pointer ${
                hasSleepTimer
                  ? "px-2.5 bg-[#ECE6FF] dark:bg-[#3A3352] border-[#C9BDF4] text-[#6D5BA8] dark:text-[#D5C9FA]"
                  : "w-10 bg-[var(--bg-card)] border-[var(--border-soft)] text-[var(--text-primary)]"
              }`}
            >
              <MoonStar className="w-4 h-4 shrink-0" />
              {hasSleepTimer && (
                <span className="text-[10px] font-bold tabular-nums">
                  {sleepAfterTrack ? "จบเพลง" : formatDuration(sleepRemainingSec)}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                setActiveTab((prev) => (prev === "lyrics" ? "cover" : "lyrics"))
              }
              aria-label="Toggle lyrics"
              className={`w-10 h-10 rounded-full border flex items-center justify-center shadow-xs active:scale-90 transition-all cursor-pointer ${
                activeTab === "lyrics"
                  ? "bg-[#FFE5DD] dark:bg-[#3A3352] border-[#FFB5A7] dark:border-[#C9BDF4] text-[#E6745E] dark:text-[#D5C9FA]"
                  : "bg-[var(--bg-card)] border-[var(--border-soft)] text-[var(--text-primary)]"
              }`}
            >
              <MicVocal className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() =>
                setActiveTab((prev) => (prev === "queue" ? "cover" : "queue"))
              }
              aria-label="Toggle queue"
              className={`w-10 h-10 rounded-full border flex items-center justify-center shadow-xs active:scale-90 transition-all cursor-pointer ${
                activeTab === "queue"
                  ? "bg-[#FFE5DD] dark:bg-[#3A3352] border-[#FFB5A7] dark:border-[#C9BDF4] text-[#E6745E] dark:text-[#D5C9FA]"
                  : "bg-[var(--bg-card)] border-[var(--border-soft)] text-[var(--text-primary)]"
              }`}
            >
              <ListMusic className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Content: Cover, Synced Lyrics, or Queue */}
        {activeTab === "lyrics" ? (
          <LyricsView
            track={currentTrack}
            currentTime={currentTime}
            onSeek={seekTo}
          />
        ) : activeTab === "queue" ? (
          <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 py-2">
            <div className="flex items-center justify-between mb-3 px-1">
              <h3 className="text-sm font-bold text-[var(--text-secondary)]">
                Up Next ({queue.length})
              </h3>
              {queue.length > 1 && (
                <button
                  type="button"
                  onClick={clearUpcomingQueue}
                  className="text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[#D95B66] active:scale-95 transition-all cursor-pointer"
                >
                  ล้างคิวถัดไป
                </button>
              )}
            </div>
            {queue.map((item, idx) => {
              const active = item.videoId === currentTrack.videoId;
              const isDragging = dragIndex === idx;
              const isDragOver = dragOverIndex === idx && dragIndex !== idx;

              return (
                <div
                  key={`${item.videoId}-${idx}`}
                  draggable
                  onDragStart={(e) => {
                    setDragIndex(idx);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dragOverIndex !== idx) setDragOverIndex(idx);
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === idx) setDragOverIndex(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIndex !== null && dragIndex !== idx) {
                      reorderQueue(dragIndex, idx);
                    }
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`flex items-center gap-2 p-2 rounded-3xl border transition-all ${
                    isDragging
                      ? "opacity-45 scale-[0.98]"
                      : isDragOver
                      ? "ring-2 ring-[#FF947E] dark:ring-[#C9BDF4] bg-[#FFF6F2] dark:bg-[#383152]"
                      : active
                      ? "bg-[#FFF1EB] dark:bg-[#312B44] border-[#FFB5A7] dark:border-[#C9BDF4]"
                      : "bg-[var(--bg-card)] border-[var(--border-soft)]"
                  }`}
                >
                  {/* Drag Handle */}
                  <div
                    title="ลากเพื่อสลับลำดับ"
                    className="pl-1 text-[var(--text-secondary)]/60 hover:text-[var(--text-primary)] cursor-grab active:cursor-grabbing shrink-0"
                  >
                    <GripVertical className="w-4 h-4" />
                  </div>

                  {/* Track Info (tap to play) */}
                  <button
                    type="button"
                    onClick={() => playTrack(item, queue)}
                    className="flex items-center gap-2.5 flex-1 min-w-0 text-left active:scale-[0.98] transition-transform cursor-pointer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      className="w-10 h-10 rounded-2xl object-cover shrink-0"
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

                  {/* Touch-friendly Up/Down + Remove Controls */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => reorderQueue(idx, idx - 1)}
                      aria-label="เลื่อนขึ้น"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] disabled:opacity-25 active:scale-90 transition-all cursor-pointer"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === queue.length - 1}
                      onClick={() => reorderQueue(idx, idx + 1)}
                      aria-label="เลื่อนลง"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] disabled:opacity-25 active:scale-90 transition-all cursor-pointer"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromQueue(idx)}
                      aria-label="เอาออกจากคิว"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[#FFE6E6] dark:hover:bg-[#492C33] hover:text-[#D95B66] active:scale-90 transition-all cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
            <p className="text-[10px] text-center text-[var(--text-secondary)]/60 pt-2">
              ลากไอคอนจุดด้านซ้ายเพื่อสลับลำดับ หรือใช้ปุ่มขึ้น/ลงบนมือถือ
            </p>
          </div>
        ) : (
          <div className="flex-1 flex flex-col justify-center items-center my-2">
            {/* Spinning Vinyl Disc + Cover */}
            <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
              <div
                className={`w-full h-full rounded-full p-3 bg-gradient-to-br from-[#FFE5DD] via-[#F8D9E6] to-[#D4F1E7] dark:from-[#342E49] dark:via-[#2B273A] dark:to-[#283B3A] shadow-[0_20px_50px_rgba(62,51,56,0.16)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.5)] ${
                  isPlaying && !isLoadingStream
                    ? "animate-vinyl"
                    : "animate-vinyl-paused"
                }`}
              >
                <div className="relative w-full h-full rounded-full overflow-hidden ring-4 ring-white/70 dark:ring-white/10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={currentTrack.thumbnail}
                    alt={currentTrack.title}
                    className="w-full h-full object-cover"
                  />
                  {/* Vinyl center spindle */}
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-14 h-14 rounded-full bg-[var(--bg-main)]/90 backdrop-blur-sm border-4 border-[#FFB5A7]/70 dark:border-[#C9BDF4]/60 shadow-inner flex items-center justify-center">
                      <div className="w-3.5 h-3.5 rounded-full bg-[#FF9E8A] dark:bg-[#C9BDF4]" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <div className="mt-4 px-4 py-2 rounded-2xl bg-[#FFE7E7] dark:bg-[#492C33] text-[#C94C57] dark:text-[#FFB3BC] text-xs flex items-center gap-2 max-w-full">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="truncate">{error}</span>
              </div>
            )}
          </div>
        )}

        {/* Track Title & Quick Actions */}
        <div className="mt-auto pt-3 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-bold text-[var(--text-primary)] truncate">
                {currentTrack.title}
              </h2>
              <p className="text-sm text-[var(--text-secondary)] truncate mt-0.5">
                {currentTrack.author}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={cycleEqPreset}
                title={
                  playbackMode === "youtube"
                    ? "โหมด EQ ใช้ได้เมื่อเล่นผ่าน Piped Direct Stream"
                    : "สลับโหมด Equalizer (Normal / Bass+ / Warm / Vocal)"
                }
                className={`h-10 px-3 rounded-full border text-[11px] font-bold flex items-center gap-1 transition-all active:scale-90 cursor-pointer ${
                  eqPreset !== "normal"
                    ? "bg-[#FFE5DD] dark:bg-[#3A3352] border-[#FFB5A7] dark:border-[#C9BDF4] text-[#D96953] dark:text-[#E0D6FF]"
                    : "bg-[var(--bg-card)] border-[var(--border-soft)] text-[var(--text-secondary)]"
                }`}
              >
                <AudioLines className="w-3.5 h-3.5" />
                <span>{eqLabel[eqPreset]}</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleFavorite(currentTrack)}
                aria-label="Toggle favorite"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
                  favorited
                    ? "bg-[#FFE2EC] dark:bg-[#4A2F42] text-[#EC6B93]"
                    : "bg-[var(--bg-card)] border border-[var(--border-soft)] text-[var(--text-secondary)]"
                }`}
              >
                <Heart className={`w-4 h-4 ${favorited ? "fill-current" : ""}`} />
              </button>

              <button
                type="button"
                onClick={() => openPlaylistModal(currentTrack)}
                aria-label="Add to playlist"
                className="w-10 h-10 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] text-[var(--text-secondary)] hover:text-[#55B293] flex items-center justify-center active:scale-90 transition-all cursor-pointer"
              >
                <ListPlus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrubbing Progress Bar */}
          <div>
            <input
              type="range"
              min={0}
              max={safeDuration || 100}
              step={1}
              value={Math.min(currentTime, safeDuration || 100)}
              onChange={(e) => seekTo(Number(e.target.value))}
              aria-label="Seek audio position"
              className="w-full cozy-slider"
              style={{
                background: `linear-gradient(to right, var(--accent-primary) ${progressPct}%, var(--bg-elevated) ${progressPct}%)`,
                borderRadius: "9999px",
                height: "8px",
              }}
            />
            <div className="flex justify-between text-xs font-medium text-[var(--text-secondary)] mt-2 tabular-nums">
              <span>{formatDuration(currentTime)}</span>
              <span>{formatDuration(safeDuration)}</span>
            </div>
          </div>

          {/* Main Playback Controls */}
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label="Toggle shuffle"
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
                isShuffle
                  ? "bg-[#E2F5EE] dark:bg-[#293F3C] text-[#4EA88C] dark:text-[#9FE2CB]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              }`}
            >
              <Shuffle className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={playPrevious}
              aria-label="Previous track"
              className="w-13 h-13 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] text-[var(--text-primary)] flex items-center justify-center shadow-xs active:scale-90 transition-transform cursor-pointer"
            >
              <SkipBack className="w-6 h-6 fill-current" />
            </button>

            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="w-18 h-18 rounded-full bg-gradient-to-br from-[#FF9E8A] via-[#F6A6BC] to-[#98DFC6] dark:from-[#C9BDF4] dark:to-[#9FE2CB] text-white dark:text-[#1E1C26] flex items-center justify-center shadow-[0_12px_28px_rgba(255,158,138,0.45)] dark:shadow-[0_12px_28px_rgba(201,189,244,0.3)] active:scale-90 transition-transform cursor-pointer"
            >
              {isLoadingStream ? (
                <Loader2 className="w-7 h-7 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-7 h-7 fill-current" />
              ) : (
                <Play className="w-7 h-7 fill-current translate-x-[2px]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => playNext(false)}
              aria-label="Next track"
              className="w-13 h-13 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] text-[var(--text-primary)] flex items-center justify-center shadow-xs active:scale-90 transition-transform cursor-pointer"
            >
              <SkipForward className="w-6 h-6 fill-current" />
            </button>

            <button
              type="button"
              onClick={cycleRepeat}
              aria-label={`Repeat mode: ${repeatMode}`}
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
                repeatMode !== "off"
                  ? "bg-[#FFE5DD] dark:bg-[#3A3352] text-[#E6745E] dark:text-[#C9BDF4]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              }`}
            >
              {repeatMode === "one" ? (
                <Repeat1 className="w-5 h-5" />
              ) : (
                <Repeat className="w-5 h-5" />
              )}
            </button>
          </div>

          {/* Desktop Volume Slider (iOS uses hardware buttons) */}
          <div className="hidden sm:flex items-center gap-3 px-4 pt-1">
            <Volume2 className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Volume"
              className="w-full cozy-slider"
              style={{
                background: `linear-gradient(to right, var(--accent-secondary) ${volume * 100}%, var(--bg-elevated) ${volume * 100}%)`,
                borderRadius: "9999px",
                height: "6px",
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
