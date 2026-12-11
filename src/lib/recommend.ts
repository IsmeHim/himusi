"use client";

import { searchPiped } from "@/lib/piped";
import type {
  FavoriteTrackDoc,
  PlayHistoryDoc,
  PlaylistDoc,
  Track,
} from "@/types/music";

export interface TasteProfile {
  topArtists: { name: string; score: number }[];
  vibes: string[];
  isMostlyThai: boolean;
  knownVideoIds: Set<string>;
}

const VIBE_KEYWORDS: { tag: string; query: string; regex: RegExp }[] = [
  { tag: "Lo-fi / Chill", query: "lofi chill beats", regex: /lo-?fi|chill|study|beats|ambient/i },
  { tag: "Thai Rock / Band", query: "เพลงร็อกไทย ฮิต", regex: /paradox|bodyslam|big ass|potato|silly fools|loso|cocktail|three man down|tilly birds|taitong|rock|band/i },
  { tag: "Thai Indie", query: "เพลงอินดี้ไทย ฟังสบาย", regex: /indie|polycat|safeplanet|whal & dolph|dept|scrubb|bowkylion|anatomy rabbit|fellow fellow|อินดี้/i },
  { tag: "Pop / T-Pop", query: "T-Pop เพลงป๊อปไทยฮิต", regex: /pop|t-pop|nont tanont|ink waruntorn|jeff satur|billkin|pp krit|4eve|bus|ป๊อป/i },
  { tag: "Acoustic / Sleep", query: "เพลงอะคูสติก ฟังสบาย", regex: /acoustic|piano|unplugged|sleep|soft|อะคูสติก|ก่อนนอน/i },
  { tag: "R&B / Hip-Hop", query: "thai r&b hip hop chill", regex: /r&b|hip ?hop|rap|urboytj|f\.hero|youngohm|saran|แร็ป/i },
  { tag: "J-Pop / Anime", query: "jpop anime chill hits", regex: /[\u3040-\u30ff]|yoasobi|ado|kenshi|official hige|anime|ost/i },
  { tag: "K-Pop", query: "kpop chill hits", regex: /[\uac00-\ud7af]|newjeans|bts|blackpink|iu|aespa|ive|k-?pop/i },
];

function cleanArtistName(raw: string): string {
  return raw
    .replace(/\s*-\s*topic$/i, "")
    .replace(/\s*vevo$/i, "")
    .replace(/\s*official$/i, "")
    .trim();
}

export function buildTasteProfile(
  favorites: FavoriteTrackDoc[],
  recentTracks: PlayHistoryDoc[],
  topTracks: PlayHistoryDoc[],
  playlists: PlaylistDoc[]
): TasteProfile {
  const artistScores = new Map<string, number>();
  const vibeScores = new Map<string, number>();
  const knownVideoIds = new Set<string>();

  let thaiCount = 0;
  let totalCount = 0;

  const ingest = (track: Track, weight: number) => {
    if (!track.videoId) return;
    knownVideoIds.add(track.videoId);
    totalCount += 1;

    const combined = `${track.title} ${track.author}`;
    if (/[\u0E00-\u0E7F]/.test(combined)) {
      thaiCount += 1;
    }

    const artist = cleanArtistName(track.author || "");
    if (artist && artist.toLowerCase() !== "unknown artist") {
      artistScores.set(artist, (artistScores.get(artist) ?? 0) + weight);
    }

    for (const v of VIBE_KEYWORDS) {
      if (v.regex.test(combined)) {
        vibeScores.set(v.tag, (vibeScores.get(v.tag) ?? 0) + weight);
      }
    }
  };

  // Weighted signals: playCount & favorites have highest weight
  topTracks.forEach((t) => ingest(t, Math.min(18, (t.playCount || 1) * 3)));
  favorites.forEach((t) => ingest(t, 5));
  recentTracks.slice(0, 8).forEach((t, i) => ingest(t, Math.max(1, 4 - i * 0.4)));
  playlists.forEach((pl) => pl.tracks.forEach((t) => ingest(t, 2)));

  const topArtists = [...artistScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, score]) => ({ name, score }));

  const vibes = [...vibeScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([tag]) => tag);

  const isMostlyThai = totalCount > 0 ? thaiCount / totalCount >= 0.4 : true;

  return {
    topArtists,
    vibes,
    isMostlyThai,
    knownVideoIds,
  };
}

function pickWeighted<T extends { score: number }>(items: T[], count: number): T[] {
  const pool = [...items];
  const chosen: T[] = [];
  while (chosen.length < count && pool.length > 0) {
    const total = pool.reduce((sum, x) => sum + x.score, 0);
    let r = Math.random() * total;
    let pickedIdx = 0;
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i].score;
      if (r <= 0) {
        pickedIdx = i;
        break;
      }
    }
    chosen.push(pool.splice(pickedIdx, 1)[0]);
  }
  return chosen;
}

export interface SmartRecommendationResult {
  tracks: Track[];
  subtitle: string;
  tasteTags: string[];
}

/**
 * Multi-seed personalized recommendation algorithm:
 * 1) Builds weighted TasteProfile from Favorites, PlayHistory (playCount), and Playlists
 * 2) Runs parallel Piped discovery queries across top affinity artists + inferred vibe/genre
 * 3) Filters out already-known tracks, scores candidates by affinity & duration, and enforces artist diversity
 */
export async function fetchSmartRecommendations(
  profile: TasteProfile,
  limit = 8
): Promise<SmartRecommendationResult> {
  const queries: string[] = [];
  const tasteTags: string[] = [];

  const pickedArtists = pickWeighted(profile.topArtists, 2);
  for (const a of pickedArtists) {
    tasteTags.push(a.name);
    queries.push(a.name);
  }

  // Add inferred genre/vibe query for discovery beyond exact artists
  const topVibeTag = profile.vibes[0];
  if (topVibeTag) {
    tasteTags.push(topVibeTag);
    const vibeDef = VIBE_KEYWORDS.find((v) => v.tag === topVibeTag);
    if (vibeDef) queries.push(vibeDef.query);
  } else if (pickedArtists.length > 0) {
    queries.push(
      profile.isMostlyThai
        ? `เพลงแนว ${pickedArtists[0].name}`
        : `${pickedArtists[0].name} similar songs`
    );
  }

  // Cold-start fallback when user has no listening history yet
  if (queries.length === 0) {
    queries.push("เพลงไทย ฟังสบาย", "thai indie pop");
    tasteTags.push("เพลงฟังสบาย", "Thai Pop");
  }

  const settled = await Promise.allSettled(
    queries.slice(0, 3).map((q) => searchPiped(q, "music_songs"))
  );

  const candidates: Track[] = [];
  const seen = new Set<string>();

  for (const res of settled) {
    if (res.status !== "fulfilled") continue;
    for (const track of res.value.tracks) {
      if (!track.videoId || seen.has(track.videoId)) continue;
      seen.add(track.videoId);
      candidates.push(track);
    }
  }

  const artistRankMap = new Map(
    profile.topArtists.map((a, idx) => [a.name.toLowerCase(), 6 - idx])
  );

  // Score every candidate track
  const scored = candidates.map((track) => {
    let score = Math.random() * 2.5; // slight jitter so "สุ่มใหม่" feels fresh

    // Strongly prefer NEW tracks the user hasn't favorited or played yet
    if (!profile.knownVideoIds.has(track.videoId)) {
      score += 8;
    }

    // Sweet-spot song duration (90s to 450s = 1.5 to 7.5 min)
    if (track.duration >= 90 && track.duration <= 450) {
      score += 4;
    } else if (track.duration > 600) {
      score -= 6; // penalize 1-hour mixes
    }

    // Affinity boost for liked artists
    const cleanA = cleanArtistName(track.author).toLowerCase();
    for (const [favArtist, rankBonus] of artistRankMap.entries()) {
      if (cleanA.includes(favArtist) || favArtist.includes(cleanA)) {
        score += rankBonus * 1.4;
      }
    }

    // Language affinity boost
    const isThai = /[\u0E00-\u0E7F]/.test(`${track.title} ${track.author}`);
    if (profile.isMostlyThai && isThai) {
      score += 2.5;
    }

    return { track, score, artistKey: cleanA || track.videoId };
  });

  scored.sort((a, b) => b.score - a.score);

  // Enforce diversity: max 2 songs per artist so recommendations feel varied
  const finalTracks: Track[] = [];
  const artistCounts = new Map<string, number>();

  for (const item of scored) {
    if (finalTracks.length >= limit) break;
    const count = artistCounts.get(item.artistKey) ?? 0;
    if (count >= 2) continue;
    artistCounts.set(item.artistKey, count + 1);
    finalTracks.push(item.track);
  }

  const subtitle =
    pickedArtists.length > 0
      ? `วิเคราะห์จากเพลงโปรด & ประวัติการฟัง (${pickedArtists.map((a) => a.name).join(", ")})`
      : "คัดเพลงฟังสบายมาให้ลองฟัง (ยิ่งกดใจ/ฟังเยอะ ยิ่งแนะนำแม่นขึ้น)";

  return {
    tracks: finalTracks,
    subtitle,
    tasteTags: tasteTags.slice(0, 3),
  };
}
