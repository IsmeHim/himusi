"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Clock,
  Flame,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trophy,
  Tv,
  Upload,
  UserMinus,
  Video,
  X,
} from "lucide-react";
import {
  extractChannelId,
  fetchPipedChannelVideos,
  fetchTrendingVideos,
  formatDuration,
  formatUploadedThai,
  formatViewsThai,
  searchPiped,
  searchPipedChannels,
  type ChannelSummary,
} from "@/lib/piped";
import type { Track } from "@/types/music";
import { SearchSuggestions } from "@/components/SearchSuggestions";
import { useSettingsStore } from "@/store/useSettingsStore";

interface SubscribedChannel {
  _id?: string;
  channelId: string;
  name: string;
  avatar?: string;
}

type FeedCategory =
  | "trending"
  | "for_you"
  | "subscriptions"
  | "sports"
  | "gaming"
  | "podcast"
  | "vlog"
  | "live";

const CATEGORIES: { id: FeedCategory; label: string; queries?: string[] }[] = [
  {
    id: "trending",
    label: "มาแรง",
    queries: [
      "คลิปมาแรง ไทย วันนี้",
      "ยอดนิยม ไทย ล่าสุด",
      "วาไรตี้ ไทย ล่าสุด",
      "ข่าวเด่น วันนี้ ไทย",
    ],
  },
  { id: "for_you", label: "แนะนำ" },
  { id: "subscriptions", label: "ช่องที่ติดตาม" },
  {
    id: "sports",
    label: "กีฬา",
    queries: [
      "Monomax ไฮไลท์ฟุตบอล ล่าสุด",
      "ไฮไลท์พรีเมียร์ลีก ล่าสุด",
      "ไฮไลท์บอลเมื่อคืน ล่าสุด",
      "ฟุตบอลวันนี้ ไฮไลท์",
      "มวยไทย ONE ล่าสุด",
    ],
  },
  {
    id: "gaming",
    label: "เกม",
    queries: [
      "แคสเกม ไทย ล่าสุด",
      "เกมใหม่ ไทย วันนี้",
      "GTA ไทย ล่าสุด",
      "Valorant ROV ไทย ล่าสุด",
    ],
  },
  {
    id: "podcast",
    label: "เล่าเรื่อง / พอดแคสต์",
    queries: [
      "เรื่องเล่า หลอน ล่าสุด",
      "พอดแคสต์ ไทย ล่าสุด",
      "The Ghost Radio ล่าสุด",
      "ทอล์กโชว์ สัมภาษณ์ ไทย ล่าสุด",
    ],
  },
  {
    id: "vlog",
    label: "อาหาร / เที่ยว",
    queries: [
      "พากิน ร้านเด็ด ล่าสุด",
      "พาเที่ยว ไทย vlog ล่าสุด",
      "รีวิวอาหาร สตรีทฟู้ด ล่าสุด",
      "เที่ยวต่างประเทศ vlog ไทย ล่าสุด",
    ],
  },
  {
    id: "live",
    label: "ไลฟ์สด",
    queries: [
      "LIVE สด ไทย วันนี้",
      "ถ่ายทอดสด กีฬา เกม ไทย",
      "สตรีมสด ไทย ตอนนี้",
    ],
  },
];

function rankFreshVideos(
  tracks: Track[],
  watchedSet: Set<string>,
  seed: number
): Track[] {
  const now = Date.now();
  const seen = new Set<string>();
  const unique: Track[] = [];
  for (const t of tracks) {
    if (!t.videoId || seen.has(t.videoId)) continue;
    seen.add(t.videoId);
    unique.push(t);
  }

  return unique.sort((a, b) => {
    const aWatched = watchedSet.has(a.videoId) ? 1 : 0;
    const bWatched = watchedSet.has(b.videoId) ? 1 : 0;
    if (aWatched !== bWatched) return aWatched - bWatched;

    const aTime = a.uploaded ?? 0;
    const bTime = b.uploaded ?? 0;

    // Strongly prioritize videos uploaded within the last 7 days by exact recency
    const aRecent = aTime > now - 7 * 86_400_000;
    const bRecent = bTime > now - 7 * 86_400_000;
    if (aRecent && bRecent && aTime !== bTime) {
      return bTime - aTime;
    }
    if (aRecent !== bRecent) return aRecent ? -1 : 1;

    if (aTime !== bTime && (aTime > 0 || bTime > 0)) {
      return bTime - aTime;
    }

    // Deterministic rotation tie-breaker so each refresh shifts order naturally
    const aHash = (a.videoId.charCodeAt(0) + seed * 17) % 29;
    const bHash = (b.videoId.charCodeAt(0) + seed * 17) % 29;
    return bHash - aHash;
  });
}

function parseTakeoutCsv(csvText: string): { channelId: string; name: string }[] {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim());
  const results: { channelId: string; name: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (i === 0 && line.toLowerCase().includes("channel id")) continue;
    const parts = line.split(",");
    if (parts.length >= 3) {
      const channelId = parts[0].replace(/^"|"$/g, "").trim();
      const name = parts.slice(2).join(",").replace(/^"|"$/g, "").trim();
      if (channelId.startsWith("UC") && name) {
        results.push({ channelId, name });
      }
    }
  }
  return results;
}

const ENDLESS_DISCOVERY_QUERIES = [
  "คลิปมาแรง ไทย ล่าสุด",
  "วาไรตี้ ตลก ไทย ล่าสุด",
  "รีวิว ไอที มือถือ ล่าสุด",
  "แคสเกม สนุกๆ ไทย",
  "พากิน พาเที่ยว ไทย",
  "เรื่องเล่า หลอน พอดแคสต์",
  "ไฮไลท์ฟุตบอล พรีเมียร์ลีก ล่าสุด",
  "สรุปข่าว วันนี้ ไทย",
];

export default function WatchHubPage() {
  const router = useRouter();

  const [subs, setSubs] = useState<SubscribedChannel[]>([]);
  const [category, setCategory] = useState<FeedCategory>("trending");
  const [selectedChannelId, setSelectedChannelId] = useState<string>("all");
  const [feed, setFeed] = useState<Track[]>([]);
  const [feedNextPage, setFeedNextPage] = useState<string | null>(null);
  const [activeFeedQuery, setActiveFeedQuery] = useState<string>("");
  const [discoveryCursor, setDiscoveryCursor] = useState<number>(0);
  const [refreshTick, setRefreshTick] = useState<number>(() =>
    Math.floor(Math.random() * 10)
  );
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [loadingMoreFeed, setLoadingMoreFeed] = useState(false);

  const [searchMode, setSearchMode] = useState<"videos" | "channels">("videos");
  const [query, setQuery] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchHistory = useSettingsStore((s) => s.searchHistory);
  const addSearchHistory = useSettingsStore((s) => s.addSearchHistory);
  const watchedVideoIds = useSettingsStore((s) => s.watchedVideoIds);
  const [channelResults, setChannelResults] = useState<ChannelSummary[]>([]);
  const [videoSearchResults, setVideoSearchResults] = useState<Track[] | null>(null);
  const [videoSearchNextPage, setVideoSearchNextPage] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const loadMoreLockRef = useRef<boolean>(false);

  const loadSubscriptions = useCallback(async () => {
    try {
      const res = await fetch("/api/subscriptions", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && Array.isArray(data.subscriptions)) {
        setSubs(data.subscriptions);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadSubscriptions();
  }, [loadSubscriptions]);

  const loadFeed = useCallback(async () => {
    setLoadingFeed(true);
    setFeedNextPage(null);
    setActiveFeedQuery("");
    setDiscoveryCursor(refreshTick);
    const watchedSet = new Set(useSettingsStore.getState().watchedVideoIds);

    try {
      if (category === "trending") {
        const trendQueries = CATEGORIES[0].queries || [];
        const q = trendQueries[refreshTick % trendQueries.length] || "คลิปมาแรง ไทย วันนี้";
        const [trendingRes, freshSearchRes] = await Promise.allSettled([
          fetchTrendingVideos("TH"),
          searchPiped(q, "videos"),
        ]);

        const combined: Track[] = [];
        if (freshSearchRes.status === "fulfilled") {
          combined.push(...freshSearchRes.value.tracks);
          setFeedNextPage(freshSearchRes.value.nextpage);
          setActiveFeedQuery(q);
        }
        if (trendingRes.status === "fulfilled") {
          combined.push(...trendingRes.value);
        }
        setFeed(rankFreshVideos(combined, watchedSet, refreshTick));
        return;
      }

      if (category === "subscriptions") {
        if (subs.length === 0) {
          setFeed([]);
          return;
        }
        const targets =
          selectedChannelId === "all"
            ? subs.slice(0, 8)
            : subs.filter((s) => s.channelId === selectedChannelId);

        const settled = await Promise.allSettled(
          targets.map((s) => fetchPipedChannelVideos(s.channelId, s.name))
        );

        const merged: Track[] = [];
        for (const r of settled) {
          if (r.status === "fulfilled") merged.push(...r.value);
        }
        setFeed(rankFreshVideos(merged, watchedSet, refreshTick));
        return;
      }

      if (category === "for_you") {
        const freshQ =
          ENDLESS_DISCOVERY_QUERIES[
            refreshTick % ENDLESS_DISCOVERY_QUERIES.length
          ];
        const jobs: Promise<Track[]>[] = [
          fetchTrendingVideos("TH"),
          searchPiped(freshQ, "videos").then((r) => {
            setFeedNextPage(r.nextpage);
            setActiveFeedQuery(freshQ);
            return r.tracks;
          }),
        ];
        if (subs.length > 0) {
          for (const ch of subs.slice(0, 4)) {
            jobs.push(fetchPipedChannelVideos(ch.channelId, ch.name));
          }
        }

        const settled = await Promise.allSettled(jobs);
        const merged: Track[] = [];
        for (const r of settled) {
          if (r.status === "fulfilled") merged.push(...r.value);
        }
        setFeed(rankFreshVideos(merged, watchedSet, refreshTick));
        return;
      }

      const catDef = CATEGORIES.find((c) => c.id === category);
      const qList = catDef?.queries || [];
      if (qList.length > 0) {
        // Run 2 rotated queries in parallel so newly uploaded videos (e.g. Monomax highlights) always appear!
        const q1 = qList[refreshTick % qList.length];
        const q2 = qList[(refreshTick + 1) % qList.length];
        const queriesToRun = q1 === q2 ? [q1] : [q1, q2];

        const settled = await Promise.allSettled(
          queriesToRun.map((q) => searchPiped(q, "videos"))
        );

        const combined: Track[] = [];
        if (settled[0]?.status === "fulfilled") {
          combined.push(...settled[0].value.tracks);
          setFeedNextPage(settled[0].value.nextpage);
          setActiveFeedQuery(q1);
        }
        if (settled[1]?.status === "fulfilled") {
          combined.push(...settled[1].value.tracks);
        }

        setFeed(rankFreshVideos(combined, watchedSet, refreshTick));
      }
    } catch {
      setFeed([]);
    } finally {
      setLoadingFeed(false);
    }
  }, [category, subs, selectedChannelId, refreshTick]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  // Endless Infinite Scroll loader for Watch Hub & Search Results
  const loadMoreFeed = useCallback(async () => {
    if (loadMoreLockRef.current || loadingFeed) return;
    loadMoreLockRef.current = true;
    setLoadingMoreFeed(true);

    try {
      // 1) Paginate active video search results
      if (videoSearchResults !== null) {
        if (!videoSearchNextPage || !query.trim()) return;
        const res = await searchPiped(query.trim(), "videos", videoSearchNextPage);
        setVideoSearchNextPage(res.nextpage);
        setVideoSearchResults((prev) => {
          const base = prev || [];
          const seen = new Set(base.map((v) => v.videoId));
          return [...base, ...res.tracks.filter((v) => !seen.has(v.videoId))];
        });
        return;
      }

      // 2) Paginate current category query or cycle endless discovery queries
      const targetQuery =
        activeFeedQuery ||
        ENDLESS_DISCOVERY_QUERIES[discoveryCursor % ENDLESS_DISCOVERY_QUERIES.length];

      const res = await searchPiped(targetQuery, "videos", feedNextPage);
      if (res.nextpage) {
        setFeedNextPage(res.nextpage);
        setActiveFeedQuery(targetQuery);
      } else {
        const nextCursor = discoveryCursor + 1;
        setDiscoveryCursor(nextCursor);
        setFeedNextPage(null);
        setActiveFeedQuery(
          ENDLESS_DISCOVERY_QUERIES[nextCursor % ENDLESS_DISCOVERY_QUERIES.length]
        );
      }

      if (res.tracks.length > 0) {
        setFeed((prev) => {
          const seen = new Set(prev.map((v) => v.videoId));
          const unique = res.tracks.filter((v) => !seen.has(v.videoId));
          return unique.length > 0 ? [...prev, ...unique] : prev;
        });
      }
    } catch {
      // ignore transient errors
    } finally {
      loadMoreLockRef.current = false;
      setLoadingMoreFeed(false);
    }
  }, [
    loadingFeed,
    videoSearchResults,
    videoSearchNextPage,
    query,
    activeFeedQuery,
    discoveryCursor,
    feedNextPage,
  ]);

  useEffect(() => {
    const el = loadMoreSentinelRef.current;
    if (!el || loadingFeed) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMoreFeed();
        }
      },
      { rootMargin: "320px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMoreFeed, loadingFeed]);

  const executeWatchSearch = async (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    setShowSuggestions(false);
    addSearchHistory(trimmed);
    setSearching(true);
    try {
      if (searchMode === "channels") {
        const found = await searchPipedChannels(trimmed);
        setChannelResults(found.slice(0, 8));
        setVideoSearchResults(null);
      } else {
        const res = await searchPiped(trimmed, "videos");
        setVideoSearchResults(res.tracks);
        setVideoSearchNextPage(res.nextpage);
        setChannelResults([]);
      }
    } catch {
      setChannelResults([]);
      setVideoSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeWatchSearch(query);
  };

  const handleClearSearch = () => {
    setQuery("");
    setChannelResults([]);
    setVideoSearchResults(null);
  };

  const handleSubscribe = async (ch: ChannelSummary) => {
    try {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: ch.channelId,
          name: ch.name,
          avatar: ch.avatar,
        }),
      });
      if (res.ok) {
        await loadSubscriptions();
      }
    } catch {
      // ignore
    }
  };

  const handleUnsubscribe = async (channelId: string) => {
    setSubs((prev) => prev.filter((s) => s.channelId !== channelId));
    if (selectedChannelId === channelId) setSelectedChannelId("all");
    await fetch(
      `/api/subscriptions?channelId=${encodeURIComponent(channelId)}`,
      { method: "DELETE" }
    );
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseTakeoutCsv(text);
      if (parsed.length === 0) {
        setStatusMsg("ไม่พบข้อมูลช่องในไฟล์ CSV (ใช้ไฟล์ subscriptions.csv จาก Google Takeout)");
        return;
      }
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bulk: parsed }),
      });
      const data = await res.json();
      if (res.ok) {
        setSubs(data.subscriptions || []);
        setStatusMsg(`นำเข้าช่องที่ติดตามเรียบร้อย ${data.imported} ช่อง!`);
      }
    } catch {
      setStatusMsg("อ่านไฟล์ CSV ไม่สำเร็จ");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const openVideoPage = (video: Track) => {
    const chId = extractChannelId(video.uploaderUrl);
    router.push(
      `/watch/${encodeURIComponent(video.videoId)}?title=${encodeURIComponent(
        video.title
      )}&author=${encodeURIComponent(video.author)}${
        chId ? `&channelId=${encodeURIComponent(chId)}` : ""
      }`
    );
  };

  const openChannelProfile = (ch: {
    channelId: string;
    name: string;
    avatar?: string;
  }) => {
    router.push(
      `/channel/${encodeURIComponent(ch.channelId)}?name=${encodeURIComponent(
        ch.name
      )}${ch.avatar ? `&avatar=${encodeURIComponent(ch.avatar)}` : ""}`
    );
  };

  const subIds = new Set(subs.map((s) => s.channelId));
  const displayedVideos = videoSearchResults ?? feed;

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 pt-2">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Watch
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            ดูคลิปมาแรง ไลฟ์สด และช่องที่ติดตาม แยกจากโหมดเพลง
          </p>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleImportCsv}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 rounded-full bg-[#E2F5EE] dark:bg-[#273E3C] text-[#42987B] dark:text-[#9FE2CB] text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>นำเข้า CSV</span>
          </button>
        </div>
      </header>

      {statusMsg && (
        <div className="rounded-2xl px-4 py-2.5 bg-[#E8F8F2] dark:bg-[#243937] text-[#3E9477] dark:text-[#9FE2CB] text-xs font-semibold">
          {statusMsg}
        </div>
      )}

      {/* Search Videos or Channels */}
      <form onSubmit={handleSearch} className="space-y-2">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setShowSuggestions(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowSuggestions(true);
            }}
            autoComplete="off"
            placeholder={
              searchMode === "videos"
                ? "ค้นหาคลิปวิดีโอ หรือไลฟ์สด..."
                : "ค้นหาชื่อช่องเพื่อกดติดตาม..."
            }
            className="w-full rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] pl-10 pr-24 py-2.5 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none focus:ring-2 focus:ring-[#FFB5A7] dark:focus:ring-[#C9BDF4]"
          />

          <div className="absolute right-1.5 flex items-center gap-1">
            {query && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear"
                className="w-7 h-7 rounded-full bg-[var(--bg-elevated)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              disabled={!query.trim() || searching}
              className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#FF9E8A] to-[#F5A9C1] dark:from-[#C9BDF4] dark:to-[#9FE2CB] text-white dark:text-[#1E1C26] text-xs font-bold disabled:opacity-45 active:scale-95 transition-transform cursor-pointer"
            >
              {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "ค้นหา"}
            </button>
          </div>

          <SearchSuggestions
            query={query}
            open={showSuggestions}
            history={searchHistory}
            onSelect={(term) => {
              setQuery(term);
              void executeWatchSearch(term);
            }}
            onFill={(term) => {
              setQuery(term);
              setShowSuggestions(true);
            }}
            onClose={() => setShowSuggestions(false)}
          />
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)]">
          <button
            type="button"
            onClick={() => setSearchMode("videos")}
            className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
              searchMode === "videos"
                ? "bg-[#FFE5DD] dark:bg-[#3A3352] text-[#D96953] dark:text-[#E0D6FF]"
                : "text-[var(--text-secondary)]"
            }`}
          >
            ค้นหาคลิป
          </button>
          <button
            type="button"
            onClick={() => setSearchMode("channels")}
            className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
              searchMode === "channels"
                ? "bg-[#E2F5EE] dark:bg-[#273E3C] text-[#42987B] dark:text-[#9FE2CB]"
                : "text-[var(--text-secondary)]"
            }`}
          >
            ค้นหาช่องติดตาม
          </button>
        </div>
      </form>

      {/* Channel Search Results */}
      {channelResults.length > 0 && (
        <section className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] p-3.5 space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-[var(--text-secondary)]">
              ผลการค้นหาช่อง
            </span>
            <button
              type="button"
              onClick={() => setChannelResults([])}
              className="text-[11px] font-semibold text-[var(--text-secondary)] cursor-pointer"
            >
              ปิด
            </button>
          </div>
          {channelResults.map((ch) => {
            const subscribed = subIds.has(ch.channelId);
            return (
              <div
                key={ch.channelId}
                className="flex items-center justify-between gap-2.5 p-2 rounded-2xl bg-[var(--bg-elevated)]/65"
              >
                <button
                  type="button"
                  onClick={() => openChannelProfile(ch)}
                  className="flex items-center gap-2.5 min-w-0 text-left flex-1 cursor-pointer"
                >
                  {ch.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={ch.avatar}
                      alt={ch.name}
                      className="w-9 h-9 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-[#FFE5DD] dark:bg-[#3A3352] flex items-center justify-center shrink-0">
                      <Tv className="w-4 h-4 text-[#D96953] dark:text-[#C9BDF4]" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {ch.name}
                    </p>
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      แตะเพื่อดูโปรไฟล์และค้นหาคลิปในช่อง
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    subscribed
                      ? void handleUnsubscribe(ch.channelId)
                      : void handleSubscribe(ch)
                  }
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1 shrink-0 active:scale-95 transition-all cursor-pointer ${
                    subscribed
                      ? "bg-[#D9F4EA] dark:bg-[#27403B] text-[#45A183] dark:text-[#9FE2CB]"
                      : "bg-[#3E3338] dark:bg-[#F6F1F8] text-white dark:text-[#1E1C26]"
                  }`}
                >
                  {subscribed ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>ติดตามแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3 h-3" />
                      <span>ติดตาม</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </section>
      )}

      {/* Always-Visible Subscribed Channels Profile Strip */}
      {subs.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-[var(--text-secondary)]">
              ช่องที่คุณติดตาม ({subs.length}) — แตะเพื่อเข้าโปรไฟล์ช่อง
            </span>
          </div>
          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
            {subs.map((ch) => (
              <button
                key={ch.channelId}
                type="button"
                onClick={() => openChannelProfile(ch)}
                className="flex flex-col items-center gap-1.5 w-16 shrink-0 active:scale-95 transition-transform cursor-pointer"
              >
                <div className="w-12 h-12 rounded-full ring-2 ring-[#FFB5A7]/70 dark:ring-[#C9BDF4]/60 bg-[var(--bg-card)] overflow-hidden flex items-center justify-center shadow-xs">
                  {ch.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={ch.avatar}
                      alt={ch.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-sm font-bold text-[#D96953] dark:text-[#C9BDF4]">
                      {ch.name.charAt(0)}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-bold text-[var(--text-primary)] truncate w-full text-center">
                  {ch.name}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* YouTube-Style Discovery Category Pills */}
      {!videoSearchResults && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
          {CATEGORIES.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 inline-flex items-center gap-1 transition-all active:scale-95 cursor-pointer ${
                  active
                    ? "bg-gradient-to-r from-[#FFE5DD] to-[#DDF5EC] dark:from-[#3C3454] dark:to-[#273E3C] text-[#D96953] dark:text-[#E0D6FF] shadow-2xs"
                    : "bg-[var(--bg-card)] border border-[var(--border-soft)] text-[var(--text-secondary)]"
                }`}
              >
                {c.id === "trending" && <Flame className="w-3 h-3" />}
                {c.id === "for_you" && <Sparkles className="w-3 h-3" />}
                {c.id === "sports" && <Trophy className="w-3 h-3" />}
                <span>{c.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Subscribed Channels Strip (shown when viewing Subscriptions category) */}
      {!videoSearchResults && category === "subscriptions" && subs.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
          <button
            type="button"
            onClick={() => setSelectedChannelId("all")}
            className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer ${
              selectedChannelId === "all"
                ? "bg-[#3E3338] dark:bg-[#F6F1F8] text-white dark:text-[#1E1C26]"
                : "bg-[var(--bg-card)] border border-[var(--border-soft)] text-[var(--text-secondary)]"
            }`}
          >
            ทั้งหมด ({subs.length})
          </button>

          {subs.map((ch) => {
            const active = selectedChannelId === ch.channelId;
            return (
              <div
                key={ch.channelId}
                className={`inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-full border shrink-0 ${
                  active
                    ? "bg-[#FFF1EB] dark:bg-[#312B44] border-[#FFB5A7] dark:border-[#C9BDF4]"
                    : "bg-[var(--bg-card)] border-[var(--border-soft)]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedChannelId(ch.channelId)}
                  className="flex items-center gap-1.5 cursor-pointer"
                >
                  {ch.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={ch.avatar}
                      alt={ch.name}
                      className="w-5 h-5 rounded-full object-cover"
                    />
                  ) : (
                    <span className="w-5 h-5 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[10px] font-bold">
                      {ch.name.charAt(0)}
                    </span>
                  )}
                  <span className="text-xs font-bold text-[var(--text-primary)] max-w-[100px] truncate">
                    {ch.name}
                  </span>
                </button>
                {active && (
                  <button
                    type="button"
                    onClick={() => void handleUnsubscribe(ch.channelId)}
                    title="เลิกติดตาม"
                    className="w-4 h-4 text-[var(--text-secondary)] hover:text-[#D95B66] flex items-center justify-center cursor-pointer"
                  >
                    <UserMinus className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Video Grid Feed */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-1.5">
            <Video className="w-4 h-4 text-[#55B293] dark:text-[#9FE2CB]" />
            <span>
              {videoSearchResults
                ? `ผลการค้นหา "${query}"`
                : CATEGORIES.find((c) => c.id === category)?.label || "วิดีโอ"}
            </span>
          </h2>

          {videoSearchResults ? (
            <button
              type="button"
              onClick={handleClearSearch}
              className="text-xs font-bold text-[#D96953] dark:text-[#C9BDF4] cursor-pointer"
            >
              กลับหน้าฟีด
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              disabled={loadingFeed}
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95 transition-transform cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingFeed ? "animate-spin" : ""}`}
              />
              <span>รีเฟรชคลิปใหม่</span>
            </button>
          )}
        </div>

        {loadingFeed && displayedVideos.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-52 rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] animate-pulse"
              />
            ))}
          </div>
        ) : displayedVideos.length === 0 ? (
          <div className="rounded-[2rem] bg-[var(--bg-card)] border border-[var(--border-soft)] p-8 text-center space-y-2.5">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#E8F8F2] dark:bg-[#273E3C] flex items-center justify-center text-[#55B293] dark:text-[#9FE2CB]">
              <Tv className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-[var(--text-primary)]">
              {category === "subscriptions" && subs.length === 0
                ? "ยังไม่ได้ติดตามช่องไหนเลย"
                : "ยังไม่มีคลิปในหมวดนี้"}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              ลองสลับไปดูหมวด “มาแรง” หรือค้นหาช่องที่ชอบด้านบนได้เลย
            </p>
          </div>
        ) : (
          <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {displayedVideos.map((video) => {
              const uploadedText = formatUploadedThai(
                video.uploaded,
                video.uploadedDate
              );
              const viewsText = formatViewsThai(video.views);
              const isWatched = watchedVideoIds.includes(video.videoId);
              const isNew24h =
                Boolean(video.uploaded) &&
                Date.now() - (video.uploaded || 0) < 24 * 3_600_000;

              return (
                <button
                  key={video.videoId}
                  type="button"
                  onClick={() => openVideoPage(video)}
                  className={`group rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] overflow-hidden text-left hover:border-[#FFB5A7]/60 dark:hover:border-[#C9BDF4]/50 active:scale-[0.98] transition-all cursor-pointer ${
                    isWatched ? "opacity-75" : ""
                  }`}
                >
                  <div className="relative aspect-video bg-[var(--bg-elevated)] overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={video.thumbnail}
                      alt={video.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                    <span className="absolute inset-0 bg-black/15 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="w-11 h-11 rounded-full bg-white/90 text-[#3E3338] flex items-center justify-center shadow-md">
                        <Play className="w-5 h-5 fill-current translate-x-[1px]" />
                      </span>
                    </span>
                    {isNew24h && !isWatched && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-gradient-to-r from-[#FF947E] to-[#F5A9C1] text-white text-[10px] font-bold shadow-xs">
                        ใหม่
                      </span>
                    )}
                    {isWatched && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 text-white/90 text-[10px] font-bold">
                        ดูแล้ว
                      </span>
                    )}
                    {video.duration > 0 ? (
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-bold tabular-nums">
                        {formatDuration(video.duration)}
                      </span>
                    ) : (
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-[#E55B65] text-white text-[10px] font-bold">
                        LIVE
                      </span>
                    )}
                  </div>

                  <div className="p-3 space-y-1">
                    <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] line-clamp-2 leading-snug">
                      {video.title}
                    </p>
                    <p className="text-[11px] font-semibold text-[var(--text-secondary)] truncate">
                      {video.author}
                    </p>
                    {(viewsText || uploadedText) && (
                      <p className="text-[10px] text-[var(--text-secondary)]/85 flex items-center gap-1 flex-wrap">
                        {viewsText && <span>{viewsText}</span>}
                        {viewsText && uploadedText && <span>•</span>}
                        {uploadedText && (
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="w-2.5 h-2.5 opacity-75" />
                            {uploadedText}
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Endless Infinite Scroll Sentinel */}
          <div ref={loadMoreSentinelRef} className="flex justify-center pt-3">
            <button
              type="button"
              disabled={loadingMoreFeed}
              onClick={() => void loadMoreFeed()}
              className="px-5 py-2.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] text-xs font-bold text-[var(--text-primary)] flex items-center gap-2 active:scale-95 transition-transform cursor-pointer"
            >
              {loadingMoreFeed ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF947E] dark:text-[#C9BDF4]" />
                  <span>กำลังโหลดคลิปเพิ่ม...</span>
                </>
              ) : (
                <span>โหลดคลิปเพิ่ม</span>
              )}
            </button>
          </div>
          </div>
        )}
      </section>
    </div>
  );
}
