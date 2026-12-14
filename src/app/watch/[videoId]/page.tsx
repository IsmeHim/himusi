"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Headphones,
  Play,
  Plus,
  Subtitles,
  Tv,
} from "lucide-react";
import {
  extractChannelId,
  formatDuration,
  formatUploadedThai,
  formatViewsThai,
  searchPiped,
  searchPipedChannels,
} from "@/lib/piped";
import type { Track } from "@/types/music";
import { usePlayerStore } from "@/store/usePlayerStore";
import { useSettingsStore } from "@/store/useSettingsStore";

function WatchPageContent() {
  const params = useParams<{ videoId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();

  const videoId = params?.videoId || "";
  const title = searchParams.get("title") || "YouTube Video";
  const author = searchParams.get("author") || "YouTube";
  const channelIdParam = searchParams.get("channelId") || "";

  const isMusicPlaying = usePlayerStore((s) => s.isPlaying);
  const toggleMusicPlay = usePlayerStore((s) => s.togglePlay);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const setMediaMode = usePlayerStore((s) => s.setMediaMode);
  const setFullPlayerOpen = usePlayerStore((s) => s.setFullPlayerOpen);
  const markVideoWatched = useSettingsStore((s) => s.markVideoWatched);

  const [captionsOn, setCaptionsOn] = useState(false);
  const [related, setRelated] = useState<Track[]>([]);
  const [loadingRelated, setLoadingRelated] = useState(true);
  const [subscribed, setSubscribed] = useState(false);
  const [subBusy, setSubBusy] = useState(false);

  // Record this video as watched & pause Music Player automatically
  useEffect(() => {
    if (videoId) {
      markVideoWatched(videoId);
    }
    if (isMusicPlaying) {
      toggleMusicPlay();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  // Check if channel is already subscribed
  useEffect(() => {
    fetch("/api/subscriptions", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const list = (d.subscriptions || []) as { name: string }[];
        const found = list.some(
          (s) => s.name.toLowerCase() === author.toLowerCase()
        );
        setSubscribed(found);
      })
      .catch(() => {});
  }, [author]);

  // Load related videos (just like YouTube Up Next feed)
  useEffect(() => {
    if (!videoId) return;
    let cancelled = false;
    setLoadingRelated(true);

    const query = author && author !== "YouTube" ? author : title;
    searchPiped(query, "videos")
      .then(({ tracks }) => {
        if (!cancelled) {
          setRelated(tracks.filter((t) => t.videoId !== videoId).slice(0, 12));
        }
      })
      .catch(() => {
        if (!cancelled) setRelated([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingRelated(false);
      });

    return () => {
      cancelled = true;
    };
  }, [videoId, author, title]);

  const handleQuickSubscribe = async () => {
    if (subBusy || !author || author === "YouTube") return;
    setSubBusy(true);
    try {
      const channels = await searchPipedChannels(author);
      const best = channels[0];
      if (!best) return;
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: best.channelId,
          name: best.name,
          avatar: best.avatar,
        }),
      });
      if (res.ok) setSubscribed(true);
    } finally {
      setSubBusy(false);
    }
  };

  const handleOpenInMusic = () => {
    const track: Track = {
      videoId,
      title,
      author,
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      duration: 0,
    };
    setMediaMode("audio");
    playTrack(track, [track]);
    setFullPlayerOpen(true);
  };

  const embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(
    videoId
  )}?autoplay=1&playsinline=1&rel=0&modestbranding=1&cc_load_policy=${
    captionsOn ? 1 : 0
  }`;

  return (
    <div className="space-y-4">
      {/* Top Back Bar */}
      <div className="flex items-center justify-between pt-1">
        <Link
          href="/channels"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] text-xs font-bold text-[var(--text-primary)] active:scale-95 transition-transform"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>กลับไปหน้า Watch</span>
        </Link>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCaptionsOn((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-3 py-2 rounded-full border text-xs font-bold active:scale-95 transition-all cursor-pointer ${
              captionsOn
                ? "bg-[#FFE5DD] dark:bg-[#3A3352] border-[#FFB5A7] dark:border-[#C9BDF4] text-[#D96953] dark:text-[#E0D6FF]"
                : "bg-[var(--bg-card)] border-[var(--border-soft)] text-[var(--text-secondary)]"
            }`}
          >
            <Subtitles className="w-3.5 h-3.5" />
            <span>CC</span>
          </button>

          <button
            type="button"
            onClick={handleOpenInMusic}
            title="ย้ายไปฟังในโหมดเพลง"
            className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] text-xs font-bold text-[var(--text-primary)] active:scale-95 transition-all cursor-pointer"
          >
            <Headphones className="w-3.5 h-3.5 text-[#FF947E] dark:text-[#C9BDF4]" />
            <span>ฟังเป็นเพลง</span>
          </button>
        </div>
      </div>

      {/* Dedicated 16:9 YouTube Video Player (completely separate from Music Player) */}
      <div className="w-full aspect-video rounded-3xl overflow-hidden bg-black shadow-xl border border-[var(--border-soft)]">
        <iframe
          key={`${videoId}-${captionsOn}`}
          src={embedUrl}
          title={title}
          className="w-full h-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
          allowFullScreen
        />
      </div>

      {/* Video Metadata & Channel Subscribe Card */}
      <section className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] p-4 space-y-3">
        <h1 className="text-base sm:text-lg font-bold text-[var(--text-primary)] leading-snug">
          {title}
        </h1>

        <div className="flex items-center justify-between gap-3 pt-1 border-t border-[var(--border-soft)]">
          <button
            type="button"
            onClick={async () => {
              if (channelIdParam) {
                router.push(
                  `/channel/${encodeURIComponent(
                    channelIdParam
                  )}?name=${encodeURIComponent(author)}`
                );
                return;
              }
              const found = await searchPipedChannels(author).catch(() => []);
              if (found[0]) {
                router.push(
                  `/channel/${encodeURIComponent(
                    found[0].channelId
                  )}?name=${encodeURIComponent(
                    found[0].name
                  )}&avatar=${encodeURIComponent(found[0].avatar)}`
                );
              }
            }}
            className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-80 transition-opacity cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#FFE5DD] to-[#DDF5EC] dark:from-[#3A3352] dark:to-[#273E3C] flex items-center justify-center shrink-0">
              <Tv className="w-4 h-4 text-[#D96953] dark:text-[#C9BDF4]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                {author}
              </p>
              <p className="text-[10px] text-[var(--text-secondary)]">
                แตะเพื่อเข้าโปรไฟล์ช่อง
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={subscribed || subBusy}
            onClick={() => void handleQuickSubscribe()}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 shrink-0 active:scale-95 transition-all cursor-pointer ${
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
                <span>{subBusy ? "กำลังบันทึก..." : "ติดตามช่อง"}</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Related / Up Next Videos */}
      <section className="space-y-3 pt-1">
        <h2 className="text-sm font-bold text-[var(--text-primary)] px-1">
          คลิปแนะนำถัดไป
        </h2>

        {loadingRelated ? (
          <div className="space-y-2.5">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-24 rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-2.5">
            {related.map((v) => {
              const chId = extractChannelId(v.uploaderUrl);
              const uploadedText = formatUploadedThai(v.uploaded, v.uploadedDate);
              const viewsText = formatViewsThai(v.views);

              return (
                <button
                  key={v.videoId}
                  type="button"
                  onClick={() =>
                    router.push(
                      `/watch/${encodeURIComponent(
                        v.videoId
                      )}?title=${encodeURIComponent(
                        v.title
                      )}&author=${encodeURIComponent(v.author)}${
                        chId ? `&channelId=${encodeURIComponent(chId)}` : ""
                      }`
                    )
                  }
                  className="w-full flex items-center gap-3 p-2 rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] text-left hover:border-[#FFB5A7]/60 dark:hover:border-[#C9BDF4]/50 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <div className="relative w-32 sm:w-36 aspect-video rounded-2xl overflow-hidden bg-[var(--bg-elevated)] shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={v.thumbnail}
                      alt={v.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-full bg-black/75 text-white text-[9px] font-bold tabular-nums">
                      {v.duration > 0 ? formatDuration(v.duration) : "LIVE"}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1 pr-1">
                    <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] line-clamp-2 leading-snug">
                      {v.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate flex items-center gap-1">
                      <Play className="w-3 h-3 shrink-0 opacity-70" />
                      <span className="truncate">{v.author}</span>
                    </p>
                    {(viewsText || uploadedText) && (
                      <p className="text-[10px] text-[var(--text-secondary)]/80 truncate">
                        {[viewsText, uploadedText].filter(Boolean).join(" • ")}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default function WatchPage() {
  return (
    <Suspense
      fallback={
        <div className="pt-4 space-y-4">
          <div className="w-full aspect-video rounded-3xl bg-[var(--bg-card)] animate-pulse" />
        </div>
      }
    >
      <WatchPageContent />
    </Suspense>
  );
}
