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
  uploaderUrl?: string;
  uploaderAvatar?: string;
  uploadedDate?: string;
  uploaded?: number;
  views?: number;
  duration?: number;
}

interface PipedSearchResponse {
  items?: PipedSearchItem[];
  nextpage?: string | null;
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

export function formatViewsThai(views?: number): string {
  if (!views || !Number.isFinite(views) || views <= 0) return "";
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M ครั้ง`;
  if (views >= 10_000) return `${(views / 10_000).toFixed(1)} หมื่น ครั้ง`;
  if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K ครั้ง`;
  return `${views} ครั้ง`;
}

export function formatUploadedThai(
  uploaded?: number,
  uploadedDate?: string
): string {
  if (uploaded && Number.isFinite(uploaded) && uploaded > 0) {
    const date = new Date(uploaded);
    const diffMs = Date.now() - uploaded;
    const diffMins = Math.floor(diffMs / 60_000);
    const diffHours = Math.floor(diffMs / 3_600_000);
    const diffDays = Math.floor(diffMs / 86_400_000);

    const dateStr = date.toLocaleDateString("th-TH", {
      day: "numeric",
      month: "short",
      year: diffDays > 300 ? "2-digit" : undefined,
    });

    let rel = "";
    if (diffMins < 60) {
      rel = `${Math.max(1, diffMins)} นาทีที่แล้ว`;
    } else if (diffHours < 24) {
      rel = `${diffHours} ชม. ที่แล้ว`;
    } else if (diffDays < 30) {
      rel = `${diffDays} วันที่แล้ว`;
    } else if (diffDays < 365) {
      rel = `${Math.floor(diffDays / 30)} เดือนที่แล้ว`;
    } else {
      rel = `${Math.floor(diffDays / 365)} ปีที่แล้ว`;
    }

    return `${dateStr} (${rel})`;
  }

  if (uploadedDate) {
    return uploadedDate
      .replace(/Streamed\s+/i, "ไลฟ์เมื่อ ")
      .replace(/(\d+)\s*seconds?\s*ago/i, "$1 วินาทีที่แล้ว")
      .replace(/(\d+)\s*minutes?\s*ago/i, "$1 นาทีที่แล้ว")
      .replace(/(\d+)\s*hours?\s*ago/i, "$1 ชม. ที่แล้ว")
      .replace(/(\d+)\s*days?\s*ago/i, "$1 วันที่แล้ว")
      .replace(/(\d+)\s*weeks?\s*ago/i, "$1 สัปดาห์ที่แล้ว")
      .replace(/(\d+)\s*months?\s*ago/i, "$1 เดือนที่แล้ว")
      .replace(/(\d+)\s*years?\s*ago/i, "$1 ปีที่แล้ว");
  }

  return "";
}

export function extractChannelId(urlOrId?: string): string {
  if (!urlOrId) return "";
  const match = urlOrId.match(/\/channel\/([^/?]+)/);
  return match ? match[1] : urlOrId.replace(/^\/+/, "");
}

function mapPipedItemToTrack(
  item: PipedSearchItem,
  fallbackAuthor?: string
): Track | null {
  if (!item.url || !item.title) return null;
  const videoId = extractVideoId(item.url);
  if (!videoId) return null;

  return {
    videoId,
    title: item.title,
    author: item.uploaderName || fallbackAuthor || "Unknown Artist",
    thumbnail:
      item.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    duration:
      typeof item.duration === "number" && item.duration > 0 ? item.duration : 0,
    uploadedDate: item.uploadedDate || undefined,
    uploaded:
      typeof item.uploaded === "number" && item.uploaded > 0
        ? item.uploaded
        : undefined,
    views:
      typeof item.views === "number" && item.views >= 0 ? item.views : undefined,
    uploaderUrl: item.uploaderUrl || undefined,
    uploaderAvatar: item.uploaderAvatar || undefined,
  };
}

export async function searchPiped(
  query: string,
  filter: SearchFilter = "music_songs",
  nextpage?: string | null
): Promise<{ tracks: Track[]; nextpage: string | null; instance: string }> {
  const trimmed = query.trim();
  if (!trimmed) {
    return {
      tracks: [],
      nextpage: null,
      instance: preferredInstance ?? PIPED_INSTANCES[0],
    };
  }

  const encodedQuery = encodeURIComponent(trimmed);
  const path = nextpage
    ? `/nextpage/search?nextpage=${encodeURIComponent(nextpage)}&q=${encodedQuery}&filter=${filter}`
    : `/search?q=${encodedQuery}&filter=${filter}`;

  const { data, instance } =
    await requestPipedWithFallback<PipedSearchResponse>(path);

  const items = Array.isArray(data.items) ? data.items : [];
  const tracks: Track[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    if (item.type && item.type !== "stream") continue;
    const mapped = mapPipedItemToTrack(item);
    if (!mapped || seen.has(mapped.videoId)) continue;
    seen.add(mapped.videoId);
    tracks.push(mapped);
  }

  return {
    tracks,
    nextpage: data.nextpage ?? null,
    instance,
  };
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

export interface ChannelSummary {
  channelId: string;
  name: string;
  avatar: string;
  subscribers?: number;
}

interface PipedChannelSearchItem {
  url?: string;
  type?: string;
  name?: string;
  thumbnail?: string;
  subscribers?: number;
}

export async function searchPipedChannels(
  query: string
): Promise<ChannelSummary[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const { data } = await requestPipedWithFallback<{
    items?: PipedChannelSearchItem[];
  }>(`/search?q=${encodeURIComponent(trimmed)}&filter=channels`);

  const items = Array.isArray(data.items) ? data.items : [];
  const channels: ChannelSummary[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    if (!item.url || !item.name) continue;
    const match = item.url.match(/\/channel\/([^/?]+)/);
    const channelId = match ? match[1] : item.url.replace(/^\/+/, "");
    if (!channelId || seen.has(channelId)) continue;
    seen.add(channelId);

    channels.push({
      channelId,
      name: item.name,
      avatar: item.thumbnail || "",
      subscribers: item.subscribers,
    });
  }

  return channels;
}

interface PipedChannelResponse {
  id?: string;
  name?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  description?: string;
  subscriberCount?: number;
  nextpage?: string | null;
  relatedStreams?: PipedSearchItem[];
}

export interface ChannelProfileData {
  channelId: string;
  name: string;
  avatar: string;
  banner: string;
  description: string;
  subscriberCount: number;
  videos: Track[];
  nextpage: string | null;
}

export async function fetchChannelNextPage(
  channelId: string,
  channelName: string,
  nextpage: string
): Promise<{ videos: Track[]; nextpage: string | null }> {
  try {
    const { data } = await requestPipedWithFallback<PipedChannelResponse>(
      `/nextpage/channel/${encodeURIComponent(channelId)}?nextpage=${encodeURIComponent(nextpage)}`
    );
    const items = Array.isArray(data.relatedStreams) ? data.relatedStreams : [];
    const videos: Track[] = [];
    const seen = new Set<string>();
    for (const item of items) {
      const mapped = mapPipedItemToTrack(item, channelName);
      if (!mapped || seen.has(mapped.videoId)) continue;
      seen.add(mapped.videoId);
      videos.push(mapped);
    }
    return { videos, nextpage: data.nextpage ?? null };
  } catch {
    return { videos: [], nextpage: null };
  }
}

export async function fetchChannelProfile(
  channelId: string,
  fallbackName?: string
): Promise<ChannelProfileData> {
  const cleanId = channelId.trim();
  let profile: ChannelProfileData = {
    channelId: cleanId,
    name: fallbackName || "YouTube Channel",
    avatar: "",
    banner: "",
    description: "",
    subscriberCount: -1,
    videos: [],
    nextpage: null,
  };

  try {
    const { data } = await requestPipedWithFallback<PipedChannelResponse>(
      `/channel/${encodeURIComponent(cleanId)}`
    );

    const items = Array.isArray(data.relatedStreams) ? data.relatedStreams : [];
    const videos: Track[] = [];
    const seen = new Set<string>();
    for (const item of items) {
      const mapped = mapPipedItemToTrack(item, data.name || fallbackName);
      if (!mapped || seen.has(mapped.videoId)) continue;
      seen.add(mapped.videoId);
      videos.push(mapped);
    }

    profile = {
      channelId: data.id || cleanId,
      name: data.name || fallbackName || "YouTube Channel",
      avatar: data.avatarUrl || "",
      banner: data.bannerUrl || "",
      description: data.description || "",
      subscriberCount:
        typeof data.subscriberCount === "number" ? data.subscriberCount : -1,
      videos,
      nextpage: data.nextpage ?? null,
    };
  } catch {
    // Keep default profile and fall through to video search fallback below
  }

  // Fetch exact channel videos via YouTube's official public RSS feed (guarantees 100% exact channel match & original Thai titles!)
  if (cleanId.startsWith("UC")) {
    try {
      const rssRes = await fetch(
        `/api/channel-feed/${encodeURIComponent(cleanId)}`,
        { cache: "no-store" }
      );
      if (rssRes.ok) {
        const rssData = (await rssRes.json()) as {
          channelName?: string;
          videos?: Track[];
        };
        if (rssData.channelName && profile.name === "YouTube Channel") {
          profile.name = rssData.channelName;
        }
        if (Array.isArray(rssData.videos) && rssData.videos.length > 0) {
          // Merge RSS (top 15 newest exact Thai titles) + any extra Piped videos
          const seen = new Set(rssData.videos.map((v) => v.videoId));
          const merged = [
            ...rssData.videos,
            ...profile.videos.filter((v) => !seen.has(v.videoId)),
          ];
          profile.videos = merged;
        }
      }
    } catch {
      // fall through
    }
  }

  // Fallback only if both RSS and Piped relatedStreams are empty — strictly match channelId or exact channel name!
  if (profile.videos.length === 0 && profile.name && profile.name !== "YouTube Channel") {
    try {
      const { tracks } = await searchPiped(profile.name, "videos");
      const nameLower = profile.name.trim().toLowerCase();
      const exactChannel = tracks.filter(
        (t) =>
          (t.uploaderUrl && t.uploaderUrl.includes(cleanId)) ||
          t.author.trim().toLowerCase() === nameLower
      );
      profile.videos = exactChannel;
    } catch {
      // ignore
    }
  }

  return profile;
}

export async function fetchPipedChannelVideos(
  channelId: string,
  channelNameFallback?: string
): Promise<Track[]> {
  const profile = await fetchChannelProfile(channelId, channelNameFallback);
  return profile.videos;
}

export async function fetchTrendingVideos(region = "TH"): Promise<Track[]> {
  try {
    const { data } = await requestPipedWithFallback<PipedSearchItem[]>(
      `/trending?region=${encodeURIComponent(region)}`
    );
    const items = Array.isArray(data) ? data : [];
    const tracks: Track[] = [];
    const seen = new Set<string>();

    for (const item of items) {
      const mapped = mapPipedItemToTrack(item, "YouTube");
      if (!mapped || seen.has(mapped.videoId)) continue;
      seen.add(mapped.videoId);
      tracks.push(mapped);
    }

    if (tracks.length > 0) return tracks;
  } catch {
    // Fallback to Thai trending video search if /trending fails
  }

  const { tracks } = await searchPiped("คลิปมาแรง ไทย ล่าสุด", "videos");
  return tracks;
}
