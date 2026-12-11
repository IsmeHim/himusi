"use client";

export interface SyncedLyricLine {
  time: number; // seconds
  text: string;
}

export interface LyricsResult {
  synced: SyncedLyricLine[] | null;
  plain: string | null;
  trackName?: string;
  artistName?: string;
  duration?: number;
}

interface LrcLibItem {
  id: number;
  trackName?: string;
  artistName?: string;
  duration?: number;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

function cleanMetadata(raw: string): string {
  return raw
    .replace(
      /\s*[\(\[【](?:official\s*(?:music\s*)?video|official\s*mv|official\s*audio|lyric\s*video|lyrics|mv|hd|4k|audio|remaster(?:ed)?|live|prod\..*?|feat\..*?|ft\..*?)[\)\]】]/gi,
      ""
    )
    .replace(/\s*-\s*topic$/i, "")
    .replace(/\s*vevo$/i, "")
    .replace(/\s*\|\s*.*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseLrc(lrc: string): SyncedLyricLine[] {
  const lines = lrc.split(/\r?\n/);
  const parsed: SyncedLyricLine[] = [];
  const timeRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const line of lines) {
    const matches = [...line.matchAll(timeRegex)];
    if (matches.length === 0) continue;

    const text = line.replace(timeRegex, "").trim();
    if (!text) continue;

    for (const m of matches) {
      const mins = parseInt(m[1], 10);
      const secs = parseInt(m[2], 10);
      const msRaw = m[3] || "0";
      const frac = parseInt(msRaw.padEnd(3, "0"), 10) / 1000;
      parsed.push({
        time: mins * 60 + secs + frac,
        text,
      });
    }
  }

  return parsed.sort((a, b) => a.time - b.time);
}

const lyricsCache = new Map<string, LyricsResult | null>();

function toResult(item: LrcLibItem): LyricsResult {
  return {
    synced: item.syncedLyrics ? parseLrc(item.syncedLyrics) : null,
    plain: item.plainLyrics || null,
    trackName: item.trackName,
    artistName: item.artistName,
    duration: item.duration,
  };
}

/**
 * Fetches lyrics from LRCLIB:
 * 1) Tries exact /api/get?track_name=&artist_name=&duration= first for best sync match
 * 2) Falls back to /api/search with duration & artist scoring
 */
export async function fetchTrackLyrics(
  title: string,
  author: string,
  duration?: number
): Promise<LyricsResult | null> {
  const cleanTitle = cleanMetadata(title);
  const cleanAuthor = cleanMetadata(author);
  const cacheKey = `${cleanTitle}::${cleanAuthor}::${Math.round(duration || 0)}`.toLowerCase();

  if (lyricsCache.has(cacheKey)) {
    return lyricsCache.get(cacheKey) ?? null;
  }

  // 1) Try exact match endpoint first
  if (cleanTitle && cleanAuthor) {
    try {
      const params = new URLSearchParams({
        track_name: cleanTitle,
        artist_name: cleanAuthor,
      });
      if (duration && duration > 0) {
        params.set("duration", String(Math.round(duration)));
      }
      const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
        headers: { Accept: "application/json" },
      });
      if (res.ok) {
        const item = (await res.json()) as LrcLibItem;
        if (item.syncedLyrics || item.plainLyrics) {
          const result = toResult(item);
          lyricsCache.set(cacheKey, result);
          return result;
        }
      }
    } catch {
      // fall through to search
    }
  }

  // 2) Fallback to search endpoint with smart duration & artist scoring
  const queries = [`${cleanTitle} ${cleanAuthor}`.trim(), cleanTitle].filter(Boolean);

  for (const q of queries) {
    try {
      const res = await fetch(
        `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`,
        { headers: { Accept: "application/json" } }
      );
      if (!res.ok) continue;
      const items = (await res.json()) as LrcLibItem[];
      if (!Array.isArray(items) || items.length === 0) continue;

      const withSynced = items.filter((i) => Boolean(i.syncedLyrics));
      const pool =
        withSynced.length > 0
          ? withSynced
          : items.filter((i) => Boolean(i.plainLyrics));
      if (pool.length === 0) continue;

      const authorLower = cleanAuthor.toLowerCase();
      const scored = [...pool].sort((a, b) => {
        const aArtistMatch =
          authorLower && (a.artistName || "").toLowerCase().includes(authorLower)
            ? 0
            : 15;
        const bArtistMatch =
          authorLower && (b.artistName || "").toLowerCase().includes(authorLower)
            ? 0
            : 15;
        const aDurDiff =
          duration && duration > 0 ? Math.abs((a.duration ?? duration) - duration) : 0;
        const bDurDiff =
          duration && duration > 0 ? Math.abs((b.duration ?? duration) - duration) : 0;
        return aArtistMatch + aDurDiff - (bArtistMatch + bDurDiff);
      });

      const result = toResult(scored[0]);
      lyricsCache.set(cacheKey, result);
      return result;
    } catch {
      // try next query
    }
  }

  lyricsCache.set(cacheKey, null);
  return null;
}

export function getSavedLyricOffset(videoId: string): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(`musi-lyric-offset-${videoId}`);
    const parsed = raw ? parseFloat(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveLyricOffset(videoId: string, offsetSec: number): void {
  if (typeof window === "undefined") return;
  try {
    if (Math.abs(offsetSec) < 0.01) {
      window.localStorage.removeItem(`musi-lyric-offset-${videoId}`);
    } else {
      window.localStorage.setItem(
        `musi-lyric-offset-${videoId}`,
        offsetSec.toFixed(2)
      );
    }
  } catch {
    // ignore storage quota errors
  }
}
