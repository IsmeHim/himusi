"use client";

import Link from "next/link";
import {
  Disc3,
  Heart,
  Moon,
  Play,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  Sun,
} from "lucide-react";
import { useLibraryStore } from "@/store/useLibraryStore";
import { usePlayerStore } from "@/store/usePlayerStore";
import { useTheme } from "@/components/ThemeProvider";
import { TrackCard } from "@/components/TrackCard";

export default function HomePage() {
  const favorites = useLibraryStore((s) => s.favorites);
  const loadingFavorites = useLibraryStore((s) => s.loadingFavorites);
  const dbError = useLibraryStore((s) => s.dbError);
  const fetchFavorites = useLibraryStore((s) => s.fetchFavorites);

  const playQueue = usePlayerStore((s) => s.playQueue);
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FFB5A7] via-[#F8C4D4] to-[#A8DFCD] flex items-center justify-center shadow-sm">
            <Disc3 className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
              Musi
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Cozy Personal Music
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchFavorites()}
            aria-label="Refresh favorites"
            className="w-10 h-10 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-90 transition-all cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 ${loadingFavorites ? "animate-spin" : ""}`}
            />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="w-10 h-10 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] flex items-center justify-center text-[var(--text-primary)] shadow-xs active:scale-90 transition-all cursor-pointer"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-[#FCD5CE]" />
            ) : (
              <Moon className="w-4 h-4 text-[#84747C]" />
            )}
          </button>
        </div>
      </header>

      {/* Cozy Hero Card with Big Tactile Shuffle Play Button */}
      <section className="relative overflow-hidden rounded-[2rem] p-6 bg-gradient-to-br from-[#FFE5DD] via-[#FCE4EC] to-[#DDF5EC] dark:from-[#332C4A] dark:via-[#2E273D] dark:to-[#243B3A] border border-white/60 dark:border-white/10 shadow-[0_12px_32px_rgba(255,181,167,0.22)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.35)]">
        <div className="relative z-10 flex flex-col gap-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/75 dark:bg-white/10 text-xs font-bold text-[#D96953] dark:text-[#D5C9FA]">
                <Heart className="w-3.5 h-3.5 fill-current" />
                My Favorites
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#3E3338] dark:text-[#F6F1F8] mt-3 leading-tight">
                {favorites.length > 0
                  ? `${favorites.length} เพลงโปรดของคุณ`
                  : "พร้อมฟังเพลงโปรดหรือยัง?"}
              </h2>
              <p className="text-xs sm:text-sm text-[#6E5C64] dark:text-[#B9B0CA] mt-1">
                ซิงก์ข้ามทุกอุปกรณ์ผ่าน MongoDB และสตรีมเสียงตรงจาก Piped API
              </p>
            </div>
            <Sparkles className="w-7 h-7 text-[#FF947E] dark:text-[#C9BDF4] shrink-0 opacity-80" />
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              disabled={favorites.length === 0}
              onClick={() => playQueue(favorites, 0, true)}
              className="flex-1 min-w-[170px] py-3.5 px-6 rounded-full bg-gradient-to-r from-[#FF947E] via-[#F49EB8] to-[#83D4B8] dark:from-[#C9BDF4] dark:to-[#9FE2CB] text-white dark:text-[#1E1C26] font-bold text-sm sm:text-base shadow-[0_10px_24px_rgba(255,148,126,0.38)] dark:shadow-[0_10px_24px_rgba(201,189,244,0.28)] flex items-center justify-center gap-2.5 disabled:opacity-45 active:scale-95 transition-transform cursor-pointer"
            >
              <Shuffle className="w-5 h-5" />
              <span>Shuffle Play</span>
            </button>

            {favorites.length > 0 && (
              <button
                type="button"
                onClick={() => playQueue(favorites, 0, false)}
                className="py-3.5 px-5 rounded-full bg-white/85 dark:bg-[#1E1C26]/70 text-[#3E3338] dark:text-[#F6F1F8] font-bold text-sm flex items-center gap-2 shadow-xs active:scale-95 transition-transform cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play All</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* MongoDB Warning Banner if not configured yet */}
      {dbError && (
        <div className="rounded-3xl p-4 bg-[#FFF0E8] dark:bg-[#3A2B30] border border-[#FFB5A7]/60 dark:border-[#E58A94]/40 text-xs text-[#9C4C3D] dark:text-[#FFC4CB] space-y-1">
          <p className="font-bold">เชื่อมต่อ MongoDB ยังไม่สำเร็จ</p>
          <p className="opacity-90 break-words">{dbError}</p>
          <p className="opacity-80">
            ตรวจสอบค่า <code className="font-mono">MONGODB_URI</code> ในไฟล์{" "}
            <code className="font-mono">.env.local</code> (คุณยังค้นหาและเล่นเพลงในหน้า Search ได้ตามปกติ)
          </p>
        </div>
      )}

      {/* Favorites List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-base font-bold text-[var(--text-primary)]">
            รายการเพลงโปรด
          </h3>
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            {favorites.length} songs
          </span>
        </div>

        {loadingFavorites && favorites.length === 0 ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-[76px] rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] animate-pulse"
              />
            ))}
          </div>
        ) : favorites.length === 0 ? (
          <div className="rounded-[2rem] bg-[var(--bg-card)] border border-[var(--border-soft)] p-8 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-full bg-[#FFF0EB] dark:bg-[#342E48] flex items-center justify-center text-[#FF947E] dark:text-[#C9BDF4]">
              <Heart className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <p className="font-bold text-[var(--text-primary)]">
                ยังไม่มีเพลงโปรดในรายการ
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                ลองไปค้นหาเพลงที่ชอบแล้วกดปุ่มหัวใจเก็บไว้ฟังได้ทุกที่เลย
              </p>
            </div>
            <Link
              href="/search"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#FFE5DD] dark:bg-[#3A3352] text-[#D96953] dark:text-[#E0D6FF] text-sm font-bold active:scale-95 transition-transform"
            >
              <Search className="w-4 h-4" />
              <span>ไปค้นหาเพลง</span>
            </Link>
          </div>
        ) : (
          <div className="space-y-2.5">
            {favorites.map((track) => (
              <TrackCard key={track.videoId} track={track} queue={favorites} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
