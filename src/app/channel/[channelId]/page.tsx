"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Clock,
  Loader2,
  Play,
  Plus,
  Search,
  Tv,
  Users,
  X,
} from "lucide-react";
import {
  fetchChannelProfile,
  formatDuration,
  formatUploadedThai,
  formatViewsThai,
  searchPiped,
  type ChannelProfileData,
} from "@/lib/piped";
import type { Track } from "@/types/music";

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
  const [loading, setLoading] = useState(true);
  const [subscribed, setSubscribed] = useState(false);

  // In-channel search
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Track[] | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!channelId) return;
    let cancelled = false;
    setLoading(true);

    fetchChannelProfile(channelId, nameHint)
      .then((data) => {
        if (!cancelled) {
          setProfile({
            ...data,
            avatar: data.avatar || avatarHint,
          });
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
      // Prefer videos whose author matches this channel
      const nameLower = profile.name.toLowerCase();
      const matchingChannel = tracks.filter((t) =>
        t.author.toLowerCase().includes(nameLower)
      );
      setSearchResults(
        matchingChannel.length > 0 ? matchingChannel : tracks.slice(0, 12)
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

  const baseVideos = profile?.videos || [];
  const displayedVideos =
    searchResults !== null
      ? searchResults
      : query.trim()
      ? baseVideos.filter((v) =>
          v.title.toLowerCase().includes(query.trim().toLowerCase())
        )
      : baseVideos;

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
          {/* Banner */}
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

          {/* Avatar + Info + Subscribe */}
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
                  {v.duration > 0 ? (
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-bold tabular-nums">
                      {formatDuration(v.duration)}
                    </span>
                  ) : (
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-[#E55B65] text-white text-[10px] font-bold">
                      LIVE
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
