"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Clock,
  Flame,
  History,
  Loader2,
  Play,
  Plus,
  Search,
  Sparkles,
  Tv,
  Users,
  X,
} from "lucide-react";
import {
  fetchChannelNextPage,
  fetchChannelProfile,
  formatDuration,
  formatUploadedThai,
  formatViewsThai,
  searchPiped,
  type ChannelProfileData,
} from "@/lib/piped";
import type { Track } from "@/types/music";

type SortMode = "latest" | "popular" | "oldest";

function formatSubscribers(count: number): string {
  if (!count || count < 0) return "";
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(2)}M ผู้ติดตาม`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K ผู้ติดตาม`;
  return `${count} ผู้ติดตาม`;
}

function ChannelProfileContent() {
  const params = useParams<{ channelId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();

  const channelId = decodeURIComponent(params?.channelId || "");
  const nameHint = searchParams.get("name") || "";
  const avatarHint = searchParams.get("avatar") || "";

  const [profile, setProfile] = useState<ChannelProfileData | null>(null);
  const [videos, setVideos] = useState<Track[]>([]);
  const [channelNextPage, setChannelNextPage] = useState<string | null>(null);
  const [archiveNextPage, setArchiveNextPage] = useState<string | null>(null);
  const [archiveExhausted, setArchiveExhausted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("latest");

  // In-channel search
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Track[] | null>(null);
  const [searching, setSearching] = useState(false);

  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const loadingMoreLockRef = useRef(false);

  useEffect(() => {
    if (!channelId) return;
    let cancelled = false;
    setLoading(true);
    setVideos([]);
    setChannelNextPage(null);
    setArchiveNextPage(null);
    setArchiveExhausted(false);

    fetchChannelProfile(channelId, nameHint)
      .then((data) => {
        if (!cancelled) {
          setProfile({
            ...data,
            avatar: data.avatar || avatarHint,
          });
          setVideos(data.videos);
          setChannelNextPage(data.nextpage);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    fetch("/api/subscriptions", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        const list = (d.subscriptions || []) as { channelId: string }[];
        setSubscribed(list.some((s) => s.channelId === channelId));
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [channelId, nameHint, avatarHint]);

  const loadMoreVideos = useCallback(async () => {
    if (!profile || loadingMoreLockRef.current || archiveExhausted) return;
    loadingMoreLockRef.current = true;
    setLoadingMore(true);

    try {
      let incoming: Track[] = [];

      // 1) Use Piped channel nextpage first if available
      if (channelNextPage) {
        const res = await fetchChannelNextPage(
          channelId,
          profile.name,
          channelNextPage
        );
        incoming = res.videos;
        setChannelNextPage(res.nextpage);
      }

      // 2) Pull older/popular archive videos of this exact channel via paginated search
      if (incoming.length === 0) {
        const res = await searchPiped(profile.name, "videos", archiveNextPage);
        const nameLower = profile.name.trim().toLowerCase();
        incoming = res.tracks.filter(
          (t) =>
            (t.uploaderUrl && t.uploaderUrl.includes(channelId)) ||
            t.author.trim().toLowerCase() === nameLower
        );
        setArchiveNextPage(res.nextpage);
        if (!res.nextpage) {
          setArchiveExhausted(true);
        }
      }

      if (incoming.length > 0) {
        setVideos((prev) => {
          const seen = new Set(prev.map((v) => v.videoId));
          const unique = incoming.filter((v) => !seen.has(v.videoId));
          return unique.length > 0 ? [...prev, ...unique] : prev;
        });
      }
    } catch {
      // ignore transient error
    } finally {
      loadingMoreLockRef.current = false;
      setLoadingMore(false);
    }
  }, [profile, channelId, channelNextPage, archiveNextPage, archiveExhausted]);

  // Infinite Scroll sentinel via IntersectionObserver
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || searchResults !== null || loading || archiveExhausted) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMoreVideos();
        }
      },
      { rootMargin: "260px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMoreVideos, searchResults, loading, archiveExhausted]);

  const handleToggleSubscribe = async () => {
    if (!profile) return;
    if (subscribed) {
      setSubscribed(false);
      await fetch(
        `/api/subscriptions?channelId=${encodeURIComponent(channelId)}`,
        { method: "DELETE" }
      );
    } else {
      setSubscribed(true);
      await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId,
          name: profile.name,
          avatar: profile.avatar,
        }),
      });
    }
  };

  const handleSearchInChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || !profile) return;
    setSearching(true);
    try {
      const { tracks } = await searchPiped(
        `${profile.name} ${trimmed}`,
        "videos"
      );
      const nameLower = profile.name.trim().toLowerCase();
      const matchingChannel = tracks.filter(
        (t) =>
          (t.uploaderUrl && t.uploaderUrl.includes(channelId)) ||
          t.author.trim().toLowerCase() === nameLower
      );
      setSearchResults(
        matchingChannel.length > 0 ? matchingChannel : tracks.slice(0, 16)
      );
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const openVideo = (v: Track) => {
    router.push(
      `/watch/${encodeURIComponent(v.videoId)}?title=${encodeURIComponent(
        v.title
      )}&author=${encodeURIComponent(v.author)}&channelId=${encodeURIComponent(
        channelId
      )}`
    );
  };

  const displayedVideos = useMemo(() => {
    const base =
      searchResults !== null
        ? searchResults
        : query.trim()
        ? videos.filter((v) =>
            v.title.toLowerCase().includes(query.trim().toLowerCase())
          )
        : videos;

    const copy = [...base];
    if (sortMode === "popular") {
      copy.sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
    } else if (sortMode === "oldest") {
      copy.sort((a, b) => {
        const ta = a.uploaded ?? Number.MAX_SAFE_INTEGER;
        const tb = b.uploaded ?? Number.MAX_SAFE_INTEGER;
        return ta - tb;
      });
    } else {
      // latest
      copy.sort((a, b) => (b.uploaded ?? 0) - (a.uploaded ?? 0));
    }
    return copy;
  }, [videos, searchResults, query, sortMode]);

  return (
    <div className="space-y-5">
      {/* Back Bar */}
      <div className="flex items-center justify-between pt-1">
        <Link
          href="/channels"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] text-xs font-bold text-[var(--text-primary)] active:scale-95 transition-transform"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>กลับไปหน้า Watch</span>
        </Link>
      </div>

      {/* Channel Profile Hero Card */}
      {loading && !profile ? (
        <div className="h-44 rounded-[2rem] bg-[var(--bg-card)] border border-[var(--border-soft)] animate-pulse" />
      ) : (
        <section className="rounded-[2rem] overflow-hidden bg-[var(--bg-card)] border border-[var(--border-soft)] shadow-xs">
          <div className="h-24 sm:h-28 w-full bg-gradient-to-r from-[#FFE5DD] via-[#F9E3F0] to-[#D8F3E9] dark:from-[#342D4A] dark:via-[#2C263C] dark:to-[#243B3A] overflow-hidden">
            {profile?.banner && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.banner}
                alt={profile.name}
                className="w-full h-full object-cover"
              />
            )}
          </div>

          <div className="p-4 sm:p-5 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-16 h-16 -mt-10 rounded-full ring-4 ring-[var(--bg-card)] bg-[var(--bg-elevated)] overflow-hidden flex items-center justify-center shrink-0 shadow-sm">
                {profile?.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.avatar}
                    alt={profile.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Tv className="w-7 h-7 text-[#D96953] dark:text-[#C9BDF4]" />
                )}
              </div>

              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] truncate">
                  {profile?.name || nameHint || "YouTube Channel"}
                </h1>
                {profile && profile.subscriberCount >= 0 && (
                  <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1 mt-0.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>{formatSubscribers(profile.subscriberCount)}</span>
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleToggleSubscribe()}
              className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer ${
                subscribed
                  ? "bg-[#D9F4EA] dark:bg-[#27403B] text-[#45A183] dark:text-[#9FE2CB]"
                  : "bg-[#3E3338] dark:bg-[#F6F1F8] text-white dark:text-[#1E1C26]"
              }`}
            >
              {subscribed ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>ติดตามแล้ว</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>ติดตามช่อง</span>
                </>
              )}
            </button>
          </div>

          {profile?.description && (
            <p className="px-5 pb-4 text-xs text-[var(--text-secondary)] line-clamp-2">
              {profile.description}
            </p>
          )}
        </section>
      )}

      {/* Search Videos Inside This Channel */}
      <form onSubmit={handleSearchInChannel} className="relative flex items-center">
        <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!e.target.value.trim()) setSearchResults(null);
          }}
          placeholder={`ค้นหาคลิปในช่อง ${profile?.name || "นี้"}...`}
          className="w-full rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] pl-10 pr-24 py-2.5 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none focus:ring-2 focus:ring-[#FFB5A7] dark:focus:ring-[#C9BDF4]"
        />
        <div className="absolute right-1.5 flex items-center gap-1">
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSearchResults(null);
              }}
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
            {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "หาคลิป"}
          </button>
        </div>
      </form>

      {/* YouTube-Style Sort Pills: Latest / Popular / Oldest */}
      <div className="flex items-center justify-between gap-2 flex-wrap px-1">
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: "latest", label: "ล่าสุด", icon: Sparkles },
              { id: "popular", label: "ยอดนิยม", icon: Flame },
              { id: "oldest", label: "เก่าสุด", icon: History },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = sortMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSortMode(id);
                  // Preload more archive videos when user taps Popular or Oldest
                  if ((id === "popular" || id === "oldest") && videos.length <= 15) {
                    void loadMoreVideos();
                  }
                }}
                className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 cursor-pointer ${
                  active
                    ? "bg-gradient-to-r from-[#FFE5DD] to-[#DDF5EC] dark:from-[#3C3454] dark:to-[#273E3C] text-[#D96953] dark:text-[#E0D6FF] shadow-2xs"
                    : "bg-[var(--bg-card)] border border-[var(--border-soft)] text-[var(--text-secondary)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
          {displayedVideos.length} คลิป
        </span>
      </div>

      {/* Channel Videos Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-52 rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] animate-pulse"
            />
          ))}
        </div>
      ) : displayedVideos.length === 0 ? (
        <div className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] p-8 text-center text-xs text-[var(--text-secondary)]">
          ไม่พบคลิปที่ตรงกับคำค้นหาในช่องนี้
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {displayedVideos.map((v) => {
              const uploadedText = formatUploadedThai(v.uploaded, v.uploadedDate);
              const viewsText = formatViewsThai(v.views);

              return (
                <button
                  key={v.videoId}
                  type="button"
                  onClick={() => openVideo(v)}
                  className="group rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] overflow-hidden text-left hover:border-[#FFB5A7]/60 dark:hover:border-[#C9BDF4]/50 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <div className="relative aspect-video bg-[var(--bg-elevated)] overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={v.thumbnail}
                      alt={v.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                    <span className="absolute inset-0 bg-black/15 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="w-11 h-11 rounded-full bg-white/90 text-[#3E3338] flex items-center justify-center shadow-md">
                        <Play className="w-5 h-5 fill-current translate-x-[1px]" />
                      </span>
                    </span>
                    {v.duration > 0 && (
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-bold tabular-nums">
                        {formatDuration(v.duration)}
                      </span>
                    )}
                  </div>

                  <div className="p-3 space-y-1">
                    <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] line-clamp-2 leading-snug">
                      {v.title}
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] flex-wrap">
                      {viewsText && <span>{viewsText}</span>}
                      {viewsText && uploadedText && <span>•</span>}
                      {uploadedText && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 opacity-70" />
                          {uploadedText}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Infinite Scroll Sentinel & Manual Load More Button */}
          {searchResults === null && !archiveExhausted && (
            <div ref={loadMoreRef} className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadMoreVideos()}
                className="px-5 py-2.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] text-xs font-bold text-[var(--text-primary)] flex items-center gap-2 active:scale-95 transition-transform cursor-pointer"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF947E] dark:text-[#C9BDF4]" />
                    <span>กำลังโหลดคลิปเก่าเพิ่ม...</span>
                  </>
                ) : (
                  <span>โหลดคลิปเพิ่ม</span>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ChannelProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="pt-4 space-y-4">
          <div className="h-44 rounded-[2rem] bg-[var(--bg-card)] animate-pulse" />
        </div>
      }
    >
      <ChannelProfileContent />
    </Suspense>
  );
}
