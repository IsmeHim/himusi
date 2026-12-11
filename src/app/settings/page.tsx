"use client";

import { useEffect, useState } from "react";
import {
  AudioLines,
  Check,
  CloudRain,
  Lock,
  Moon,
  MoonStar,
  Radio,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  TimerOff,
  Zap,
} from "lucide-react";
import {
  useSettingsStore,
  type EqPreset,
  type PlaybackEnginePreference,
} from "@/store/useSettingsStore";
import { useAmbientStore } from "@/store/useAmbientStore";
import { useTheme } from "@/components/ThemeProvider";
import { formatDuration, PIPED_INSTANCES } from "@/lib/piped";

const ENGINE_OPTIONS: {
  id: PlaybackEnginePreference;
  title: string;
  desc: string;
}[] = [
  {
    id: "auto",
    title: "Auto (แนะนำ)",
    desc: "ลองสตรีม .m4a ผ่าน Piped ก่อน หากโดนบล็อกจะสลับไป YouTube Player อัตโนมัติ",
  },
  {
    id: "youtube",
    title: "YouTube Player (เร็วสุด)",
    desc: "เล่นผ่าน YouTube IFrame ทันทีโดยไม่ต้องรอเช็ก Piped",
  },
  {
    id: "piped",
    title: "Piped Only (.m4a)",
    desc: "ดึงไฟล์เสียง .m4a จาก Piped อย่างเดียว (เหมาะเมื่อใช้ Piped ส่วนตัว)",
  },
];

export default function SettingsPage() {
  const { theme, toggleTheme } = useTheme();

  const playbackPreference = useSettingsStore((s) => s.playbackPreference);
  const customPipedInstance = useSettingsStore((s) => s.customPipedInstance);
  const sleepFadeOut = useSettingsStore((s) => s.sleepFadeOut);
  const defaultSearchFilter = useSettingsStore((s) => s.defaultSearchFilter);
  const eqPreset = useSettingsStore((s) => s.eqPreset);
  const sleepEndTime = useSettingsStore((s) => s.sleepEndTime);
  const sleepAfterTrack = useSettingsStore((s) => s.sleepAfterTrack);
  const sleepRemainingSec = useSettingsStore((s) => s.sleepRemainingSec);

  const setPlaybackPreference = useSettingsStore((s) => s.setPlaybackPreference);
  const setCustomPipedInstance = useSettingsStore((s) => s.setCustomPipedInstance);
  const setSleepFadeOut = useSettingsStore((s) => s.setSleepFadeOut);
  const setDefaultSearchFilter = useSettingsStore((s) => s.setDefaultSearchFilter);
  const setEqPreset = useSettingsStore((s) => s.setEqPreset);
  const setSleepModalOpen = useSettingsStore((s) => s.setSleepModalOpen);
  const startSleepTimer = useSettingsStore((s) => s.startSleepTimer);
  const cancelSleepTimer = useSettingsStore((s) => s.cancelSleepTimer);
  const resetSettings = useSettingsStore((s) => s.resetSettings);

  const [pipedInput, setPipedInput] = useState(customPipedInstance);
  const [savedBanner, setSavedBanner] = useState(false);

  // Ambient Mixer shortcut state
  const ambientVolumes = useAmbientStore((s) => s.volumes);
  const setAmbientOpen = useAmbientStore((s) => s.setOpen);
  const activeAmbientCount = Object.values(ambientVolumes).filter((v) => v > 0).length;

  // Passcode Lock state
  const [pinEnabled, setPinEnabled] = useState(false);
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [pinStatus, setPinStatus] = useState<string | null>(null);
  const [pinBusy, setPinBusy] = useState(false);

  useEffect(() => {
    fetch("/api/passcode", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setPinEnabled(Boolean(d.enabled)))
      .catch(() => {});
  }, []);

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinBusy) return;
    setPinBusy(true);
    setPinStatus(null);
    try {
      const res = await fetch("/api/passcode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set",
          pin: newPin,
          currentPin: pinEnabled ? currentPin : undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setPinEnabled(true);
        setCurrentPin("");
        setNewPin("");
        window.sessionStorage.setItem("musi-pin-unlocked", "1");
        setPinStatus("ตั้งรหัส PIN เรียบร้อยแล้ว!");
      } else {
        setPinStatus(data.error || "ตั้งรหัสไม่สำเร็จ");
      }
    } finally {
      setPinBusy(false);
    }
  };

  const handleDisablePin = async () => {
    if (pinBusy) return;
    setPinBusy(true);
    setPinStatus(null);
    try {
      const res = await fetch("/api/passcode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "disable", currentPin }),
      });
      const data = await res.json();
      if (res.ok) {
        setPinEnabled(false);
        setCurrentPin("");
        setNewPin("");
        setPinStatus("ปิดการล็อกด้วย PIN แล้ว");
      } else {
        setPinStatus(data.error || "รหัส PIN เดิมไม่ถูกต้อง");
      }
    } finally {
      setPinBusy(false);
    }
  };

  const hasSleepTimer = Boolean(sleepEndTime) || sleepAfterTrack;

  const handleSavePiped = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomPipedInstance(pipedInput);
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 1800);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="pt-2 space-y-1">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">ตั้งค่า</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          ปรับแต่งธีม โหมด Sleep Timer และแหล่งสตรีมเพลงตามสไตล์คุณ
        </p>
      </header>

      {/* 1. Sleep Timer Cozy Card */}
      <section className="rounded-[2rem] p-5 bg-gradient-to-br from-[#EFEAFF] via-[#F7ECFF] to-[#E0F7EF] dark:from-[#322B4A] dark:via-[#2C263E] dark:to-[#223937] border border-white/60 dark:border-white/10 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/80 dark:bg-white/10 flex items-center justify-center text-[#7764B5] dark:text-[#C9BDF4] shadow-xs">
              <MoonStar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#3E3338] dark:text-[#F6F1F8]">
                Sleep Timer
              </h2>
              <p className="text-xs text-[#6E5C64] dark:text-[#B9B0CA]">
                {hasSleepTimer
                  ? sleepAfterTrack
                    ? "กำลังทำงาน: ปิดเพลงเมื่อจบเพลงนี้"
                    : `เหลือเวลาอีก ${formatDuration(sleepRemainingSec)}`
                  : "ตั้งเวลาปิดเพลงอัตโนมัติตอนนอน"}
              </p>
            </div>
          </div>

          {hasSleepTimer ? (
            <button
              type="button"
              onClick={cancelSleepTimer}
              className="px-3.5 py-2 rounded-full bg-white/85 dark:bg-[#1E1C26]/70 text-[#D95B66] text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
            >
              <TimerOff className="w-3.5 h-3.5" />
              <span>ยกเลิก</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSleepModalOpen(true)}
              className="px-4 py-2 rounded-full bg-[#3E3338] dark:bg-[#C9BDF4] text-white dark:text-[#1E1C26] text-xs font-bold active:scale-95 transition-transform cursor-pointer"
            >
              ตั้งเวลา
            </button>
          )}
        </div>

        {/* Quick Presets */}
        <div className="flex items-center gap-2 flex-wrap">
          {[15, 30, 45, 60].map((min) => (
            <button
              key={min}
              type="button"
              onClick={() => startSleepTimer(min)}
              className="px-3.5 py-1.5 rounded-full bg-white/75 dark:bg-white/10 text-xs font-bold text-[#3E3338] dark:text-[#F6F1F8] hover:bg-white dark:hover:bg-white/20 active:scale-95 transition-all cursor-pointer"
            >
              {min} นาที
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSleepModalOpen(true)}
            className="px-3.5 py-1.5 rounded-full bg-white/55 dark:bg-white/5 text-xs font-semibold text-[#6E5C64] dark:text-[#C9BDF4] active:scale-95 transition-all cursor-pointer"
          >
            เพิ่มเติม...
          </button>
        </div>

        {/* Fade-out toggle */}
        <button
          type="button"
          onClick={() => setSleepFadeOut(!sleepFadeOut)}
          className="w-full flex items-center justify-between pt-2 border-t border-black/5 dark:border-white/10 text-left cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#3E3338] dark:text-[#F6F1F8]">
            <Sparkles className="w-3.5 h-3.5 text-[#E6745E] dark:text-[#C9BDF4]" />
            ค่อยๆ หรี่เสียงลง 10 วินาทีสุดท้าย (Fade-out)
          </span>
          <span
            className={`w-10 h-5.5 rounded-full p-0.5 transition-colors ${
              sleepFadeOut
                ? "bg-[#7ACBB1] dark:bg-[#C9BDF4]"
                : "bg-black/15 dark:bg-white/15"
            }`}
          >
            <span
              className={`block w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform ${
                sleepFadeOut ? "translate-x-4.5" : "translate-x-0"
              }`}
            />
          </span>
        </button>
      </section>

      {/* 2. Appearance Theme Card */}
      <section className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] p-5 space-y-3">
        <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
          {theme === "dark" ? (
            <Moon className="w-4 h-4 text-[#C9BDF4]" />
          ) : (
            <Sun className="w-4 h-4 text-[#FF947E]" />
          )}
          <span>ธีมสี (Appearance)</span>
        </h2>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => theme === "dark" && toggleTheme()}
            className={`p-3.5 rounded-2xl border text-left transition-all active:scale-95 cursor-pointer ${
              theme === "light"
                ? "bg-[#FFF1EB] border-[#FFB5A7] text-[#3E3338]"
                : "bg-[var(--bg-elevated)] border-transparent text-[var(--text-secondary)]"
            }`}
          >
            <Sun className="w-4 h-4 mb-1.5 text-[#FF947E]" />
            <p className="text-xs font-bold">Soft Cream</p>
            <p className="text-[11px] opacity-75">โหมดสว่างพาสเทล</p>
          </button>

          <button
            type="button"
            onClick={() => theme === "light" && toggleTheme()}
            className={`p-3.5 rounded-2xl border text-left transition-all active:scale-95 cursor-pointer ${
              theme === "dark"
                ? "bg-[#312B44] border-[#C9BDF4] text-[#F6F1F8]"
                : "bg-[var(--bg-elevated)] border-transparent text-[var(--text-secondary)]"
            }`}
          >
            <Moon className="w-4 h-4 mb-1.5 text-[#C9BDF4]" />
            <p className="text-xs font-bold">Soft Charcoal</p>
            <p className="text-[11px] opacity-75">โหมดมืดละมุนตา</p>
          </button>
        </div>
      </section>

      {/* 3. Playback Engine Preference */}
      <section className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] p-5 space-y-3">
        <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
          <Zap className="w-4 h-4 text-[#FF947E] dark:text-[#9FE2CB]" />
          <span>โหมดเล่นเสียง (Playback Engine)</span>
        </h2>

        <div className="space-y-2">
          {ENGINE_OPTIONS.map((opt) => {
            const active = playbackPreference === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPlaybackPreference(opt.id)}
                className={`w-full flex items-start justify-between gap-3 p-3.5 rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer ${
                  active
                    ? "bg-[#FFF1EB] dark:bg-[#312B44] border-[#FFB5A7] dark:border-[#C9BDF4]"
                    : "bg-[var(--bg-elevated)]/60 border-transparent"
                }`}
              >
                <div>
                  <p className="text-xs font-bold text-[var(--text-primary)]">
                    {opt.title}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                    {opt.desc}
                  </p>
                </div>
                {active && (
                  <span className="w-6 h-6 rounded-full bg-[#FF9E8A] dark:bg-[#C9BDF4] text-white dark:text-[#1E1C26] flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Custom Piped Instance & Default Search Filter */}
      <section className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] p-5 space-y-4">
        <div className="space-y-2.5">
          <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#55B293] dark:text-[#9FE2CB]" />
            <span>Custom Piped API Instance</span>
          </h2>
          <p className="text-[11px] text-[var(--text-secondary)]">
            เว้นว่างไว้เพื่อใช้ระบบ Auto-Fallback อัตโนมัติ ({PIPED_INSTANCES[0].replace("https://", "")} ฯลฯ)
          </p>

          <form onSubmit={handleSavePiped} className="flex gap-2">
            <input
              type="url"
              value={pipedInput}
              onChange={(e) => setPipedInput(e.target.value)}
              placeholder="https://your-piped-api.example.com"
              className="flex-1 rounded-full bg-[var(--bg-elevated)] px-4 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none focus:ring-2 focus:ring-[#FFB5A7] dark:focus:ring-[#C9BDF4]"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#FF9E8A] to-[#F5A9C1] dark:from-[#C9BDF4] dark:to-[#9FE2CB] text-white dark:text-[#1E1C26] text-xs font-bold active:scale-95 transition-transform cursor-pointer"
            >
              {savedBanner ? "บันทึกแล้ว!" : "บันทึก"}
            </button>
          </form>
        </div>

        <div className="pt-3 border-t border-[var(--border-soft)] space-y-2.5">
          <h3 className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            <span>โหมดค้นหาเริ่มต้น (Default Search)</span>
          </h3>
          <div className="flex gap-2">
            {(["music_songs", "videos"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setDefaultSearchFilter(mode)}
                className={`flex-1 py-2.5 rounded-full text-xs font-bold transition-all active:scale-95 cursor-pointer ${
                  defaultSearchFilter === mode
                    ? "bg-[#E2F5EE] dark:bg-[#293F3C] text-[#459D80] dark:text-[#9FE2CB]"
                    : "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                }`}
              >
                {mode === "music_songs" ? "Music Songs" : "Videos"}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Equalizer / Bass Boost Card */}
      <section className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] p-5 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
            <AudioLines className="w-4 h-4 text-[#FF947E] dark:text-[#C9BDF4]" />
            <span>Equalizer & โหมดเบสหนัก</span>
          </h2>
          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
            ปรับแต่งเสียงด้วย Web Audio API (มีผลเต็มที่เมื่อเล่นผ่าน Piped Direct Stream)
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: "normal", title: "Normal", desc: "เสียงเดิมมาตรฐาน" },
              { id: "bass", title: "Bass Boost", desc: "เบสหนักแน่น (+9dB)" },
              { id: "warm", title: "Cozy Warm", desc: "นุ่มอุ่น ลดเสียงแหลม" },
              { id: "vocal", title: "Vocal Clear", desc: "เน้นเสียงร้องคมชัด" },
            ] as { id: EqPreset; title: string; desc: string }[]
          ).map((item) => {
            const active = eqPreset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setEqPreset(item.id)}
                className={`p-3 rounded-2xl border text-left transition-all active:scale-95 cursor-pointer ${
                  active
                    ? "bg-[#FFF1EB] dark:bg-[#312B44] border-[#FFB5A7] dark:border-[#C9BDF4]"
                    : "bg-[var(--bg-elevated)]/65 border-transparent"
                }`}
              >
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  {item.title}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  {item.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Ambient Sound Mixer Quick Card */}
      <section className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] p-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#D4F3E8] to-[#A8DFCD] dark:from-[#263F3B] dark:to-[#325750] flex items-center justify-center text-[#398E72] dark:text-[#9FE2CB]">
            <CloudRain className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Ambient Sound Mixer
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {activeAmbientCount > 0
                ? `กำลังเปิดเสียงบรรยากาศ ${activeAmbientCount} เสียง`
                : "ผสมเสียงฝน กองไฟ คลื่นทะเล หรือคาเฟ่คลอเบาๆ"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setAmbientOpen(true)}
          className="px-4 py-2 rounded-full bg-[#E2F5EE] dark:bg-[#273E3C] text-[#42987B] dark:text-[#9FE2CB] text-xs font-bold active:scale-95 transition-transform cursor-pointer shrink-0"
        >
          เปิด Mixer
        </button>
      </section>

      {/* Personal 4-Digit PIN Lock Card */}
      <section className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#FF947E] dark:text-[#C9BDF4]" />
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                ล็อกแอปด้วยรหัส PIN 4 หลัก
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {pinEnabled
                  ? "เปิดใช้งานอยู่ — กันคนอื่นแก้ไขเพลย์ลิสต์เมื่อ Deploy สาธารณะ"
                  : "ยังไม่ได้เปิดใช้งาน (เลือกเปิดเพื่อความเป็นส่วนตัว)"}
              </p>
            </div>
          </div>

          {pinEnabled && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event("musi-lock-app"))}
              className="px-3 py-1.5 rounded-full bg-[#FFE5DD] dark:bg-[#3A3352] text-[#D96953] dark:text-[#E0D6FF] text-xs font-bold flex items-center gap-1 active:scale-95 transition-transform cursor-pointer shrink-0"
            >
              <Lock className="w-3 h-3" />
              <span>ล็อกเลย</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSetPin} className="space-y-2.5">
          {pinEnabled && (
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ""))}
              placeholder="รหัส PIN เดิม (4 หลัก)"
              className="w-full rounded-full bg-[var(--bg-elevated)] px-4 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none focus:ring-2 focus:ring-[#FFB5A7] dark:focus:ring-[#C9BDF4]"
            />
          )}
          <div className="flex gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
              placeholder={pinEnabled ? "รหัส PIN ใหม่ (4 หลัก)" : "ตั้งรหัส PIN ตัวเลข 4 หลัก"}
              className="flex-1 rounded-full bg-[var(--bg-elevated)] px-4 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none focus:ring-2 focus:ring-[#FFB5A7] dark:focus:ring-[#C9BDF4]"
            />
            <button
              type="submit"
              disabled={newPin.length !== 4 || pinBusy}
              className="px-4 py-2.5 rounded-full bg-[#3E3338] dark:bg-[#F6F1F8] text-white dark:text-[#1E1C26] text-xs font-bold disabled:opacity-40 active:scale-95 transition-transform cursor-pointer"
            >
              {pinEnabled ? "เปลี่ยน PIN" : "เปิดใช้ PIN"}
            </button>
          </div>
        </form>

        {pinEnabled && (
          <button
            type="button"
            disabled={currentPin.length !== 4 || pinBusy}
            onClick={() => void handleDisablePin()}
            className="text-xs font-semibold text-[#D95B66] disabled:opacity-40 cursor-pointer"
          >
            ปิดการล็อกด้วย PIN (กรอก PIN เดิมด้านบนก่อนกด)
          </button>
        )}

        {pinStatus && (
          <p className="text-xs font-semibold text-[#459D80] dark:text-[#9FE2CB]">
            {pinStatus}
          </p>
        )}
      </section>

      {/* Reset Settings */}
      <div className="flex justify-center pt-1">
        <button
          type="button"
          onClick={() => {
            resetSettings();
            setPipedInput("");
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-card)] active:scale-95 transition-all cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>รีเซ็ตการตั้งค่าเป็นค่าเริ่มต้น</span>
        </button>
      </div>
    </div>
  );
}
