"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Compass, RefreshCw, Sparkles } from "lucide-react";
import { searchPiped } from "@/lib/piped";
import {
  buildTasteProfile,
  fetchSmartRecommendations,
} from "@/lib/recommend";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { Track } from "@/types/music";
import { TrackCard } from "./TrackCard";

type MoodId = "for_you" | "thai_hits" | "lofi" | "indie" | "sleep";

const MOODS: { id: MoodId; label: string; queries: string[] }[] = [
  {
    id: "for_you",
    label: "สำหรับคุณ",
    queries: ["เพลงไทย ฟังสบาย", "เพลงฮิต 2026", "thai pop chill"],
  },
  {
    id: "thai_hits",
    label: "เพลงไทยฮิต",
    queries: ["เพลงไทยยอดนิยม", "เพลงไทยฮิตล่าสุด", "T-Pop hits"],
  },
  {
    id: "lofi",
    label: "Lo-fi ชิลๆ",
    queries: ["lofi hip hop chill", "cozy lofi beats", "cafe jazz lofi"],
  },
  {
    id: "indie",
    label: "อินดี้ / ป๊อป",
    queries: ["thai indie song", "dream pop indie", "เพลงอินดี้ไทย"],
  },
  {
    id: "sleep",
    label: "ฟังก่อนนอน",
    queries: ["เพลงฟังก่อนนอน สบายๆ", "acoustic guitar chill", "soft piano sleep"],
  },
];

// Simple in-memory cache across route navigations
const moodCache = new Map<
  MoodId,
  { tracks: Track[]; subtitle: string; tasteTags: string[] }
>();

function shufflePick<T>(arr: T[], count: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

export function RecommendedShelf() {
  const favorites = useLibraryStore((s) => s.favorites);
  const recentTracks = useLibraryStore((s) => s.recentTracks);
  const topTracks = useLibraryStore((s) => s.topTracks);
  const playlists = useLibraryStore((s) => s.playlists);

  const [mood, setMood] = useState<MoodId>("for_you");
  const [tracks, setTracks] = useState<Track[]>([]);
  const [subtitle, setSubtitle] = useState<string>("");
  const [tasteTags, setTasteTags] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const hasAutoLoadedTasteRef = useRef(false);

  const tasteProfile = useMemo(
    () => buildTasteProfile(favorites, recentTracks, topTracks, playlists),
    [favorites, recentTracks, topTracks, playlists]
  );

  const loadMood = useCallback(
    async (targetMood: MoodId, forceRefresh = false) => {
      if (!forceRefresh && moodCache.has(targetMood)) {
        const cached = moodCache.get(targetMood)!;
        setTracks(cached.tracks);
        setSubtitle(cached.subtitle);
        setTasteTags(cached.tasteTags);
        setLoading(false);
        setError(null);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        if (targetMood === "for_you") {
          const smart = await fetchSmartRecommendations(tasteProfile, 6);
          moodCache.set("for_you", smart);
          setTracks(smart.tracks);
          setSubtitle(smart.subtitle);
          setTasteTags(smart.tasteTags);
        } else {
          const found = MOODS.find((m) => m.id === targetMood) ?? MOODS[1];
          const query =
            found.queries[Math.floor(Math.random() * found.queries.length)];
          const { tracks: fetched } = await searchPiped(query, "music_songs");
          const fresh = fetched.filter(
            (t) => !tasteProfile.knownVideoIds.has(t.videoId)
          );
          const pool = fresh.length >= 6 ? fresh : fetched;
          const picked = shufflePick(pool, 6);

          const entry = {
            tracks: picked,
            subtitle: found.label,
            tasteTags: [],
          };
          moodCache.set(targetMood, entry);
          setTracks(entry.tracks);
          setSubtitle(entry.subtitle);
          setTasteTags([]);
        }
      } catch {
        setError("โหลดเพลงแนะนำไม่สำเร็จ ลองกดรีเฟรชอีกครั้งนะ");
      } finally {
        setLoading(false);
      }
    },
    [tasteProfile]
  );

  // Re-run smart taste recommendations once library data finishes hydrating
  useEffect(() => {
    const hasSignals =
      favorites.length > 0 ||
      recentTracks.length > 0 ||
      topTracks.length > 0 ||
      playlists.length > 0;

    if (mood === "for_you" && hasSignals && !hasAutoLoadedTasteRef.current) {
      hasAutoLoadedTasteRef.current = true;
      void loadMood("for_you", true);
      return;
    }
    void loadMood(mood, false);
  }, [
    mood,
    favorites.length,
    recentTracks.length,
    topTracks.length,
    playlists.length,
    loadMood,
  ]);

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between px-1">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#55B293] dark:text-[#9FE2CB]" />
            <span>เพลงแนะนำสำหรับคุณ</span>
          </h3>
          {subtitle && (
            <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => void loadMood(mood, true)}
          disabled={loading}
          aria-label="Refresh recommendations"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>สุ่มใหม่</span>
        </button>
      </div>

      {/* Mood Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        {MOODS.map((m) => {
          const active = mood === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMood(m.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 inline-flex items-center gap-1 transition-all active:scale-95 cursor-pointer ${
                active
                  ? "bg-gradient-to-r from-[#FFE5DD] to-[#DDF5EC] dark:from-[#3C3454] dark:to-[#273E3C] text-[#D96953] dark:text-[#E0D6FF] shadow-2xs"
                  : "bg-[var(--bg-card)] border border-[var(--border-soft)] text-[var(--text-secondary)]"
              }`}
            >
              {m.id === "for_you" && <Sparkles className="w-3 h-3" />}
              <span>{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* Detected Taste DNA Pills */}
      {mood === "for_you" && tasteTags.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap px-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Taste DNA:
          </span>
          {tasteTags.map((tag) => (
            <span
              key={tag}
              className="px-2.5 py-0.5 rounded-full bg-[#FFF0EB] dark:bg-[#312B44] text-[#D96953] dark:text-[#D5C9FA] text-[11px] font-semibold"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

      {/* Tracks */}
      {loading && tracks.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-[76px] rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] p-5 text-center space-y-2">
          <p className="text-xs text-[var(--text-secondary)]">{error}</p>
          <button
            type="button"
            onClick={() => void loadMood(mood, true)}
            className="px-4 py-1.5 rounded-full bg-[#FFE5DD] dark:bg-[#3A3352] text-[#D96953] dark:text-[#E0D6FF] text-xs font-bold active:scale-95 transition-transform cursor-pointer"
          >
            ลองอีกครั้ง
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {tracks.map((track) => (
            <TrackCard key={track.videoId} track={track} queue={tracks} />
          ))}
        </div>
      )}
    </section>
  );
}
