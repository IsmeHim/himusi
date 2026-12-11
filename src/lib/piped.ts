"use client";

import type { Track } from "@/types/music";
import { useSettingsStore } from "@/store/useSettingsStore";

const CUSTOM_INSTANCE = process.env.NEXT_PUBLIC_PIPED_INSTANCE?.trim();

// Prioritized live, CORS-enabled Piped Public API instances
export const PIPED_INSTANCES: string[] = [
  ...(CUSTOM_INSTANCE ? [CUSTOM_INSTANCE] : []),
  "https://api.piped.private.coffee",
  "https://pipedapi.ducks.party",
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.adminforge.de",
  "https://pipedapi.in.projectsegfau.lt",
];

const REQUEST_TIMEOUT_MS = 3000;

let preferredInstance: string | null = null;

export type SearchFilter = "music_songs" | "videos";

interface PipedSearchItem {
  url?: string;
  type?: string;
  title?: string;
  thumbnail?: string;
  uploaderName?: string;
  duration?: number;
}

interface PipedSearchResponse {
  items?: PipedSearchItem[];
}

export interface PipedAudioStream {
  url: string;
  format?: string;
  quality?: string;
  mimeType?: string;
  codec?: string;
  bitrate?: number;
  videoOnly?: boolean;
}

interface PipedStreamsResponse {
  title?: string;
  uploader?: string;
  thumbnailUrl?: string;
  duration?: number;
  audioStreams?: PipedAudioStream[];
}

export interface ResolvedAudioStream {
  url: string;
  mimeType: string;
  bitrate: number;
  instance: string;
}

function getOrderedInstances(): string[] {
  const customFromSettings =
    typeof window !== "undefined"
      ? useSettingsStore.getState().customPipedInstance
      : "";

  const baseList = customFromSettings
    ? [customFromSettings, ...PIPED_INSTANCES.filter((i) => i !== customFromSettings)]
    : [...PIPED_INSTANCES];

  if (!preferredInstance || customFromSettings) return baseList;
  return [
    preferredInstance,
    ...baseList.filter((inst) => inst !== preferredInstance),
  ];
}

async function fetchWithTimeout<T>(url: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${url}`);
    }

    const data = (await response.json()) as T;
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function requestPipedWithFallback<T>(path: string): Promise<{ data: T; instance: string }> {
  const instances = getOrderedInstances();
  const errors: string[] = [];

  for (const instance of instances) {
    const baseUrl = instance.replace(/\/+$/, "");
    try {
      const data = await fetchWithTimeout<T>(`${baseUrl}${path}`, REQUEST_TIMEOUT_MS);
      preferredInstance = baseUrl;
      return { data, instance: baseUrl };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      errors.push(`${baseUrl}: ${reason}`);
    }
  }

  throw new Error(`All Piped API instances failed.\n${errors.join("\n")}`);
}

export function extractVideoId(urlOrId: string): string {
  if (!urlOrId) return "";
  try {
    if (urlOrId.includes("v=")) {
      const parsed = new URL(
        urlOrId.startsWith("http") ? urlOrId : `https://youtube.com${urlOrId}`
      );
      const id = parsed.searchParams.get("v");
      if (id) return id;
    }
    const match = urlOrId.match(/([a-zA-Z0-9_-]{11})/);
    return match ? match[1] : urlOrId;
  } catch {
    return urlOrId;
  }
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export async function searchPiped(
  query: string,
  filter: SearchFilter = "music_songs"
): Promise<{ tracks: Track[]; instance: string }> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { tracks: [], instance: preferredInstance ?? PIPED_INSTANCES[0] };
  }

  const encodedQuery = encodeURIComponent(trimmed);
  const { data, instance } = await requestPipedWithFallback<PipedSearchResponse>(
    `/search?q=${encodedQuery}&filter=${filter}`
  );

  const items = Array.isArray(data.items) ? data.items : [];
  const tracks: Track[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    if (!item.url || !item.title) continue;
    if (item.type && item.type !== "stream") continue;
    const videoId = extractVideoId(item.url);
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);

    tracks.push({
      videoId,
      title: item.title,
      author: item.uploaderName || "Unknown Artist",
      thumbnail:
        item.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      duration: typeof item.duration === "number" && item.duration > 0 ? item.duration : 0,
    });
  }

  return { tracks, instance };
}

/**
 * Picks the best iOS-Safari-compatible audio stream (.m4a / audio/mp4 AAC).
 */
function selectBestIosAudioStream(streams: PipedAudioStream[]): PipedAudioStream | null {
  const validStreams = streams.filter((s) => Boolean(s?.url) && !s.videoOnly);
  if (validStreams.length === 0) return null;

  const mp4Streams = validStreams.filter((s) =>
    (s.mimeType || "").toLowerCase().includes("audio/mp4")
  );

  const candidates = mp4Streams.length > 0 ? mp4Streams : validStreams;
  const sorted = [...candidates].sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));

  const sweetSpot = sorted.find((s) => {
    const bps = s.bitrate ?? 0;
    return bps >= 96_000 && bps <= 192_000;
  });

  return sweetSpot ?? sorted[0] ?? null;
}

/**
 * Fetches a fresh direct audio stream URL directly from the client browser.
 * Only tries the top responsive Piped instances quickly (max 2.5s each) so
 * fallback to YouTube IFrame happens almost instantly if Piped is bot-blocked.
 */
export async function getAudioStreamUrl(videoId: string): Promise<ResolvedAudioStream> {
  const cleanId = extractVideoId(videoId);
  if (!cleanId) {
    throw new Error("Invalid videoId");
  }

  // Try only the first 2 healthiest instances for stream extraction to keep latency low
  const instances = getOrderedInstances().slice(0, 2);
  const errors: string[] = [];

  for (const instance of instances) {
    const baseUrl = instance.replace(/\/+$/, "");
    try {
      const data = await fetchWithTimeout<PipedStreamsResponse>(
        `${baseUrl}/streams/${encodeURIComponent(cleanId)}`,
        2500
      );

      const audioStreams = Array.isArray(data.audioStreams) ? data.audioStreams : [];
      const best = selectBestIosAudioStream(audioStreams);

      if (!best || !best.url) {
        throw new Error("No compatible audio/mp4 stream found");
      }

      preferredInstance = baseUrl;
      return {
        url: best.url,
        mimeType: best.mimeType || "audio/mp4",
        bitrate: best.bitrate ?? 0,
        instance: baseUrl,
      };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      errors.push(`${baseUrl}: ${reason}`);
    }
  }

  throw new Error(`Piped stream unavailable for ${cleanId}: ${errors.join(" | ")}`);
}

export function getActivePipedInstance(): string {
  return preferredInstance ?? PIPED_INSTANCES[0];
}

export function extractPlaylistId(urlOrId: string): string {
  const trimmed = urlOrId.trim();
  if (!trimmed) return "";
  try {
    if (trimmed.includes("list=")) {
      const parsed = new URL(
        trimmed.startsWith("http") ? trimmed : `https://youtube.com/${trimmed}`
      );
      const id = parsed.searchParams.get("list");
      if (id) return id;
    }
  } catch {
    // fall through
  }
  return trimmed;
}

interface PipedPlaylistResponse {
  name?: string;
  relatedStreams?: PipedSearchItem[];
}

export async function fetchPipedPlaylist(
  urlOrId: string
): Promise<{ name: string; tracks: Track[]; instance: string }> {
  const playlistId = extractPlaylistId(urlOrId);
  if (!playlistId) {
    throw new Error("ไม่พบ Playlist ID ในลิงก์ที่วาง");
  }

  const { data, instance } = await requestPipedWithFallback<PipedPlaylistResponse>(
    `/playlists/${encodeURIComponent(playlistId)}`
  );

  const items = Array.isArray(data.relatedStreams) ? data.relatedStreams : [];
  const tracks: Track[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    if (!item.url || !item.title) continue;
    const videoId = extractVideoId(item.url);
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);

    tracks.push({
      videoId,
      title: item.title,
      author: item.uploaderName || "Unknown Artist",
      thumbnail:
        item.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      duration:
        typeof item.duration === "number" && item.duration > 0 ? item.duration : 0,
    });
  }

  if (tracks.length === 0) {
    throw new Error("ไม่พบเพลงในเพลย์ลิสต์นี้ (อาจเป็นเพลย์ลิสต์ส่วนตัว)");
  }

  return {
    name: (data.name || "Imported Playlist").trim(),
    tracks,
    instance,
  };
}
