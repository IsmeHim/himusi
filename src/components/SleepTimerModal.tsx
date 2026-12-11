"use client";

import { useState } from "react";
import { MoonStar, Music2, Sparkles, TimerOff, X } from "lucide-react";
import { useSettingsStore } from "@/store/useSettingsStore";
import { formatDuration } from "@/lib/piped";

const PRESET_MINUTES = [5, 15, 30, 45, 60];

export function SleepTimerModal() {
  const isOpen = useSettingsStore((s) => s.isSleepModalOpen);
  const setSleepModalOpen = useSettingsStore((s) => s.setSleepModalOpen);
  const sleepEndTime = useSettingsStore((s) => s.sleepEndTime);
  const sleepAfterTrack = useSettingsStore((s) => s.sleepAfterTrack);
  const sleepRemainingSec = useSettingsStore((s) => s.sleepRemainingSec);
  const sleepFadeOut = useSettingsStore((s) => s.sleepFadeOut);

  const startSleepTimer = useSettingsStore((s) => s.startSleepTimer);
  const setSleepAfterTrack = useSettingsStore((s) => s.setSleepAfterTrack);
  const cancelSleepTimer = useSettingsStore((s) => s.cancelSleepTimer);
  const setSleepFadeOut = useSettingsStore((s) => s.setSleepFadeOut);

  const [customMin, setCustomMin] = useState("");

  if (!isOpen) return null;

  const isActive = Boolean(sleepEndTime) || sleepAfterTrack;

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = parseInt(customMin, 10);
    if (Number.isFinite(mins) && mins > 0 && mins <= 480) {
      startSleepTimer(mins);
      setCustomMin("");
      setSleepModalOpen(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
      onClick={() => setSleepModalOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-[2rem] bg-[var(--bg-card)] border border-[var(--border-soft)] p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#C9BDF4] to-[#A8DFCD] flex items-center justify-center text-white shadow-xs">
              <MoonStar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Sleep Timer
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                ตั้งเวลาปิดเพลงอัตโนมัติก่อนนอน
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSleepModalOpen(false)}
            aria-label="Close sleep timer"
            className="w-9 h-9 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] active:scale-90 transition-transform cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Timer Banner */}
        {isActive && (
          <div className="rounded-3xl p-4 bg-gradient-to-r from-[#ECE6FF] to-[#E1F7EF] dark:from-[#342D4C] dark:to-[#233A38] flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D5BA8] dark:text-[#C9BDF4]">
                กำลังนับถอยหลัง
              </p>
              <p className="text-xl font-bold text-[var(--text-primary)] tabular-nums mt-0.5">
                {sleepAfterTrack
                  ? "ปิดเมื่อจบเพลงนี้"
                  : formatDuration(sleepRemainingSec)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                cancelSleepTimer();
                setSleepModalOpen(false);
              }}
              className="px-3.5 py-2 rounded-full bg-white/85 dark:bg-[#1E1C26]/70 text-[#D95B66] text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
            >
              <TimerOff className="w-3.5 h-3.5" />
              <span>ยกเลิก</span>
            </button>
          </div>
        )}

        {/* Preset Pills */}
        <div className="grid grid-cols-3 gap-2">
          {PRESET_MINUTES.map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => {
                startSleepTimer(mins);
                setSleepModalOpen(false);
              }}
              className="py-3 px-3 rounded-2xl bg-[var(--bg-elevated)] hover:bg-[#FFE5DD] dark:hover:bg-[#3A3352] text-[var(--text-primary)] text-sm font-bold active:scale-95 transition-all cursor-pointer"
            >
              {mins} นาที
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setSleepAfterTrack();
              setSleepModalOpen(false);
            }}
            className="py-3 px-2 rounded-2xl bg-[#E8F8F2] dark:bg-[#253B38] text-[#459D80] dark:text-[#9FE2CB] text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer"
          >
            <Music2 className="w-3.5 h-3.5" />
            <span>จบเพลงนี้</span>
          </button>
        </div>

        {/* Custom Minutes */}
        <form onSubmit={handleCustomSubmit} className="flex gap-2">
          <input
            type="number"
            min={1}
            max={480}
            value={customMin}
            onChange={(e) => setCustomMin(e.target.value)}
            placeholder="กำหนดเอง (นาที)..."
            className="flex-1 rounded-full bg-[var(--bg-elevated)] px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none focus:ring-2 focus:ring-[#C9BDF4]"
          />
          <button
            type="submit"
            disabled={!customMin}
            className="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#C9BDF4] to-[#9FE2CB] text-[#1E1C26] text-xs font-bold disabled:opacity-45 active:scale-95 transition-transform cursor-pointer"
          >
            เริ่มนับ
          </button>
        </form>

        {/* Gentle Fade-Out Toggle */}
        <button
          type="button"
          onClick={() => setSleepFadeOut(!sleepFadeOut)}
          className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-[var(--bg-elevated)]/70 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[#FF947E] dark:text-[#C9BDF4]" />
            <div>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                ค่อยๆ หรี่เสียงก่อนหยุด (Fade-out)
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                ลดเสียงเบาลงใน 10 วินาทีสุดท้ายเพื่อไม่ให้สะดุ้งตื่น
              </p>
            </div>
          </div>
          <span
            className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
              sleepFadeOut
                ? "bg-[#8DD7BE] dark:bg-[#C9BDF4]"
                : "bg-[var(--border-soft)]"
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                sleepFadeOut ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </span>
        </button>
      </div>
    </div>
  );
}
