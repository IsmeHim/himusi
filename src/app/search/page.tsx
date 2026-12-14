"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Clock,
  Loader2,
  Music2,
  Radio,
  Search as SearchIcon,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { searchPiped, type SearchFilter } from "@/lib/piped";
import type { Track } from "@/types/music";
import { TrackCard } from "@/components/TrackCard";
import { SearchSuggestions } from "@/components/SearchSuggestions";
import { useSettingsStore } from "@/store/useSettingsStore";

export default function SearchPage() {
  const defaultSearchFilter = useSettingsStore((s) => s.defaultSearchFilter);
  const searchHistory = useSettingsStore((s) => s.searchHistory);
  const addSearchHistory = useSettingsStore((s) => s.addSearchHistory);
  const removeSearchHistory = useSettingsStore((s) => s.removeSearchHistory);
  const clearSearchHistory = useSettingsStore((s) => s.clearSearchHistory);

  const [query, setQuery] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [filter, setFilter] = useState<SearchFilter>(defaultSearchFilter);
  const [results, setResults] = useState<Track[]>([]);
  const [nextpage, setNextpage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [instanceUsed, setInstanceUsed] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const loadingMoreLockRef = useRef(false);

  const runSearch = async (searchQuery: string, searchFilter: SearchFilter) => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    addSearchHistory(trimmed);
    setLoading(true);
    setError(null);
    setHasSearched(true);
    setNextpage(null);

    try {
      const { tracks, nextpage: next, instance } = await searchPiped(
        trimmed,
        searchFilter
      );
      setResults(tracks);
      setNextpage(next);
      setInstanceUsed(instance);
    } catch (err) {
      setResults([]);
      setNextpage(null);
      setError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถเชื่อมต่อ Piped API ได้ในขณะนี้"
      );
    } finally {
      setLoading(false);
    }
  };

  const loadMoreResults = useCallback(async () => {
    if (!nextpage || !query.trim() || loadingMoreLockRef.current) return;
    loadingMoreLockRef.current = true;
    setLoadingMore(true);
    try {
      const { tracks, nextpage: next } = await searchPiped(
        query.trim(),
        filter,
        nextpage
      );
      setNextpage(next);
      setResults((prev) => {
        const seen = new Set(prev.map((t) => t.videoId));
        return [...prev, ...tracks.filter((t) => !seen.has(t.videoId))];
      });
    } catch {
      // ignore
    } finally {
      loadingMoreLockRef.current = false;
      setLoadingMore(false);
    }
  }, [nextpage, query, filter]);

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !nextpage || loading) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMoreResults();
        }
      },
      { rootMargin: "280px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMoreResults, nextpage, loading]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    void runSearch(query, filter);
  };

  const handleFilterChange = (nextFilter: SearchFilter) => {
    setFilter(nextFilter);
    if (query.trim()) {
      void runSearch(query, nextFilter);
    }
  };

  const handleClear = () => {
    setQuery("");
    setResults([]);
    setError(null);
    setHasSearched(false);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="pt-2 space-y-1">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">
          ค้นหาเพลง
        </h1>
        <p className="text-xs text-[var(--text-secondary)]">
          ดึงข้อมูลตรงจาก Piped API พร้อมระบบสลับเซิร์ฟเวอร์สำรองอัตโนมัติ
        </p>
      </header>

      {/* Rounded Search Input */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="relative flex items-center">
          <SearchIcon className="w-5 h-5 text-[var(--text-secondary)] absolute left-4 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setShowSuggestions(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowSuggestions(true);
            }}
            placeholder="พิมพ์ชื่อเพลง หรือชื่อศิลปิน..."
            enterKeyHint="search"
            autoComplete="off"
            className="w-full rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] pl-12 pr-24 py-3.5 text-sm sm:text-base text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] shadow-xs outline-none focus:border-[#FFB5A7] dark:focus:border-[#C9BDF4] focus:ring-4 focus:ring-[#FFB5A7]/20 dark:focus:ring-[#C9BDF4]/20 transition-all"
          />

          <div className="absolute right-2 flex items-center gap-1">
            {query && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear search"
                className="w-8 h-8 rounded-full bg-[var(--bg-elevated)] text-[var(--text-secondary)] flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              disabled={!query.trim() || loading}
              className="px-4 py-2 rounded-full bg-gradient-to-r from-[#FF9E8A] to-[#F5A9C1] dark:from-[#C9BDF4] dark:to-[#9FE2CB] text-white dark:text-[#1E1C26] text-xs font-bold disabled:opacity-45 active:scale-95 transition-transform cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "ค้นหา"}
            </button>
          </div>

          <SearchSuggestions
            query={query}
            open={showSuggestions}
            history={searchHistory}
            onSelect={(term) => {
              setQuery(term);
              setShowSuggestions(false);
              void runSearch(term, filter);
            }}
            onFill={(term) => {
              setQuery(term);
              setShowSuggestions(true);
            }}
            onClose={() => setShowSuggestions(false)}
          />
        </div>

        {/* Filter Pills (music_songs / videos) */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1.5 p-1 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)]">
            <button
              type="button"
              onClick={() => handleFilterChange("music_songs")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 cursor-pointer ${
                filter === "music_songs"
                  ? "bg-[#FFE5DD] dark:bg-[#3A3352] text-[#D96953] dark:text-[#E0D6FF]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <Music2 className="w-3.5 h-3.5" />
              <span>Music Songs</span>
            </button>

            <button
              type="button"
              onClick={() => handleFilterChange("videos")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 cursor-pointer ${
                filter === "videos"
                  ? "bg-[#E2F5EE] dark:bg-[#293F3C] text-[#4EA88C] dark:text-[#9FE2CB]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>Videos</span>
            </button>
          </div>

          {instanceUsed && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5AA88E] dark:text-[#9FE2CB] px-2.5 py-1 rounded-full bg-[#E8F8F2] dark:bg-[#233736]">
              <Radio className="w-3 h-3" />
              {instanceUsed.replace("https://", "")}
            </span>
          )}
        </div>
      </form>

      {/* Error State */}
      {error && (
        <div className="rounded-3xl p-4 bg-[#FFE9E9] dark:bg-[#462931] text-xs text-[#C64B58] dark:text-[#FFB3BC] whitespace-pre-line">
          {error}
        </div>
      )}

      {/* Results */}
      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-[76px] rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] animate-pulse"
            />
          ))}
        </div>
      ) : results.length > 0 ? (
        <div className="space-y-3">
          <div className="space-y-2.5">
            {results.map((track) => (
              <TrackCard key={track.videoId} track={track} queue={results} />
            ))}
          </div>

          {nextpage && (
            <div ref={loadMoreRef} className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadMoreResults()}
                className="px-5 py-2.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] text-xs font-bold text-[var(--text-primary)] flex items-center gap-2 active:scale-95 transition-transform cursor-pointer"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF947E] dark:text-[#C9BDF4]" />
                    <span>กำลังโหลดเพิ่ม...</span>
                  </>
                ) : (
                  <span>โหลดผลลัพธ์เพิ่ม</span>
                )}
              </button>
            </div>
          )}
        </div>
      ) : hasSearched && !error ? (
        <div className="rounded-[2rem] bg-[var(--bg-card)] border border-[var(--border-soft)] p-8 text-center space-y-2">
          <p className="font-bold text-[var(--text-primary)]">
            ไม่พบผลลัพธ์สำหรับ &ldquo;{query}&rdquo;
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            ลองสลับโหมดเป็น Videos หรือใช้คำค้นหาอื่นดูนะ
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Search History Chips */}
          {searchHistory.length > 0 && (
            <section className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#FF947E] dark:text-[#C9BDF4]" />
                  <span>ประวัติการค้นหา</span>
                </h2>
                <button
                  type="button"
                  onClick={clearSearchHistory}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[#D95B66] active:scale-95 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>ล้างทั้งหมด</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {searchHistory.map((term) => (
                  <div
                    key={term}
                    className="inline-flex items-center rounded-full bg-[var(--bg-elevated)] border border-[var(--border-soft)] pl-3.5 pr-1.5 py-1 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setQuery(term);
                        void runSearch(term, filter);
                      }}
                      className="pr-1.5 hover:text-[#D96953] dark:hover:text-[#D5C9FA] transition-colors cursor-pointer"
                    >
                      {term}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSearchHistory(term)}
                      aria-label={`ลบประวัติ ${term}`}
                      className="w-5 h-5 rounded-full hover:bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[#D95B66] flex items-center justify-center active:scale-90 transition-all cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="rounded-[2rem] bg-[var(--bg-card)] border border-[var(--border-soft)] p-8 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-full bg-gradient-to-br from-[#FFE5DD] to-[#DDF5EC] dark:from-[#3A3352] dark:to-[#273E3C] flex items-center justify-center text-[#E6745E] dark:text-[#C9BDF4]">
              <Music2 className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-[var(--text-primary)]">
              อยากฟังเพลงอะไรวันนี้?
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              กดที่เพลงเพื่อฟังทันที หรือกดปุ่มหัวใจ / บวกเพื่อเก็บลงคลังส่วนตัว
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
