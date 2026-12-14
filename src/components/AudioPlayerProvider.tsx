"use client";

import { useEffect, useRef, useState } from "react";
import { getAudioStreamUrl } from "@/lib/piped";
import {
  buildTasteProfile,
  fetchSmartRecommendations,
} from "@/lib/recommend";
import { MAX_QUEUE_SIZE, usePlayerStore } from "@/store/usePlayerStore";
import { useLibraryStore } from "@/store/useLibraryStore";
import { useSettingsStore, type EqPreset } from "@/store/useSettingsStore";
import { useAmbientStore } from "@/store/useAmbientStore";

const EQ_GAINS: Record<EqPreset, { low: number; mid: number; high: number }> = {
  normal: { low: 0, mid: 0, high: 0 },
  bass: { low: 9, mid: -1, high: 1.5 },
  warm: { low: 4, mid: 1, high: -3.5 },
  vocal: { low: -2, mid: 4.5, high: 2 },
};

interface EqGraph {
  ctx: AudioContext;
  low: BiquadFilterNode;
  mid: BiquadFilterNode;
  high: BiquadFilterNode;
}

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

let cachedSilentWavUrl: string | null = null;

/**
 * Generates a valid 1-second silent PCM WAV Blob URL in memory.
 * Playing this in a looped <audio> element while YouTube IFrame is active lets the
 * parent page own the iOS Lock Screen / Control Center Media Session.
 */
function getSilentWavUrl(): string | null {
  if (typeof window === "undefined") return null;
  if (cachedSilentWavUrl) return cachedSilentWavUrl;

  const sampleRate = 8000;
  const numSamples = sampleRate; // 1 second
  const buffer = new ArrayBuffer(44 + numSamples);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // ByteRate (8-bit mono)
  view.setUint16(32, 1, true); // BlockAlign
  view.setUint16(34, 8, true); // BitsPerSample
  writeStr(36, "data");
  view.setUint32(40, numSamples, true);

  // 0x80 is exact digital silence for 8-bit unsigned PCM
  new Uint8Array(buffer, 44).fill(0x80);

  const blob = new Blob([buffer], { type: "audio/wav" });
  cachedSilentWavUrl = URL.createObjectURL(blob);
  return cachedSilentWavUrl;
}

interface YTPlayer {
  loadVideoById: (videoId: string | { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  setPlaybackQuality?: (quality: string) => void;
  loadModule?: (moduleName: string) => void;
  unloadModule?: (moduleName: string) => void;
  setOption?: (moduleName: string, option: string, value: unknown) => void;
  getIframe?: () => HTMLIFrameElement;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      height?: string | number;
      width?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayer }) => void;
        onStateChange?: (event: { data: number; target: YTPlayer }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayer;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeAPI(): Promise<YTNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Browser only"));
  }
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevReady) prevReady();
      if (window.YT) {
        resolve(window.YT);
      } else {
        reject(new Error("YouTube IFrame API failed to initialize"));
      }
    };

    if (!existingScript) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => reject(new Error("Failed to load YouTube IFrame API"));
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

/**
 * Persistent Global Audio Player mounted in Root Layout.
 * 1) Primary: Resolves fresh .m4a audio streams directly from the browser via Piped API.
 * 2) Automatic Fallback: Seamlessly switches to Official YouTube IFrame Player API
 *    if public Piped instances are rate-limited/bot-blocked by YouTube.
 * 3) Full Media Session API integration for iOS Lock Screen & Bluetooth controls.
 */
export function AudioPlayerProvider() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const silentAnchorRef = useRef<HTMLAudioElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayer | null>(null);
  const ytReadyRef = useRef<boolean>(false);
  const latestRequestIdRef = useRef<number>(0);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const queueLength = usePlayerStore((s) => s.queue.length);
  const streamRequestId = usePlayerStore((s) => s.streamRequestId);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isLoadingStream = usePlayerStore((s) => s.isLoadingStream);
  const playbackMode = usePlayerStore((s) => s.playbackMode);
  const mediaMode = usePlayerStore((s) => s.mediaMode);
  const isFullPlayerOpen = usePlayerStore((s) => s.isFullPlayerOpen);
  const videoCaptions = usePlayerStore((s) => s.videoCaptions);
  const videoQuality = usePlayerStore((s) => s.videoQuality);
  const playCommandId = usePlayerStore((s) => s.playCommandId);

  const [videoStageRect, setVideoStageRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  const pendingSeekTime = usePlayerStore((s) => s.pendingSeekTime);
  const volume = usePlayerStore((s) => s.volume);

  const setIsPlaying = usePlayerStore((s) => s.setIsPlaying);
  const setIsLoadingStream = usePlayerStore((s) => s.setIsLoadingStream);
  const setIsAutoFillingQueue = usePlayerStore((s) => s.setIsAutoFillingQueue);
  const appendAutoFillTracks = usePlayerStore((s) => s.appendAutoFillTracks);
  const setError = usePlayerStore((s) => s.setError);
  const setActiveInstance = usePlayerStore((s) => s.setActiveInstance);
  const setPlaybackMode = usePlayerStore((s) => s.setPlaybackMode);
  const setProgress = usePlayerStore((s) => s.setProgress);
  const clearPendingSeek = usePlayerStore((s) => s.clearPendingSeek);
  const playNext = usePlayerStore((s) => s.playNext);
  const playPrevious = usePlayerStore((s) => s.playPrevious);
  const seekTo = usePlayerStore((s) => s.seekTo);

  const autoFillLockRef = useRef<boolean>(false);
  const lastAutoFillAtRef = useRef<number>(0);
  const sessionPlayedIdsRef = useRef<Set<string>>(new Set());
  const localStreamBlockedRef = useRef<boolean>(false);

  const fetchFavorites = useLibraryStore((s) => s.fetchFavorites);
  const fetchPlaylists = useLibraryStore((s) => s.fetchPlaylists);
  const fetchHistory = useLibraryStore((s) => s.fetchHistory);
  const recordPlay = useLibraryStore((s) => s.recordPlay);

  const sleepEndTime = useSettingsStore((s) => s.sleepEndTime);
  const sleepFadeOut = useSettingsStore((s) => s.sleepFadeOut);
  const eqPreset = useSettingsStore((s) => s.eqPreset);
  const setSleepRemainingSec = useSettingsStore((s) => s.setSleepRemainingSec);
  const cancelSleepTimer = useSettingsStore((s) => s.cancelSleepTimer);

  const preFadeVolumeRef = useRef<number | null>(null);
  const eqGraphRef = useRef<EqGraph | null>(null);

  const handleTrackEnded = () => {
    const settings = useSettingsStore.getState();
    if (settings.sleepAfterTrack) {
      settings.cancelSleepTimer();
      usePlayerStore.getState().setIsPlaying(false);
      return;
    }
    usePlayerStore.getState().playNext(true);
  };

  // Hydrate MongoDB favorites, playlists & history on mount + prepare silent WAV anchor
  useEffect(() => {
    void fetchFavorites();
    void fetchPlaylists();
    void fetchHistory();

    const anchor = silentAnchorRef.current;
    const url = getSilentWavUrl();
    if (anchor && url && !anchor.src) {
      anchor.src = url;
    }
  }, [fetchFavorites, fetchPlaylists, fetchHistory]);

  // Endless Auto-Fill Queue: keeps Up Next topped up to 20 tracks automatically
  useEffect(() => {
    if (!currentTrack) return;
    sessionPlayedIdsRef.current.add(currentTrack.videoId);

    if (queueLength >= MAX_QUEUE_SIZE || autoFillLockRef.current) return;

    // Small cooldown to avoid hammering Piped if search returns fewer items
    const now = Date.now();
    if (now - lastAutoFillAtRef.current < 4000) return;

    const timer = setTimeout(async () => {
      if (autoFillLockRef.current) return;
      const latestQueue = usePlayerStore.getState().queue;
      if (latestQueue.length >= MAX_QUEUE_SIZE) return;

      autoFillLockRef.current = true;
      lastAutoFillAtRef.current = Date.now();
      setIsAutoFillingQueue(true);

      try {
        const lib = useLibraryStore.getState();
        const profile = buildTasteProfile(
          lib.favorites,
          [
            {
              ...currentTrack,
              playCount: 3,
              lastPlayedAt: new Date().toISOString(),
            },
            ...lib.recentTracks,
          ],
          lib.topTracks,
          lib.playlists
        );

        // Exclude tracks already in queue or played in this session
        for (const t of latestQueue) profile.knownVideoIds.add(t.videoId);
        for (const id of sessionPlayedIdsRef.current) profile.knownVideoIds.add(id);

        const needed = MAX_QUEUE_SIZE - latestQueue.length;
        const result = await fetchSmartRecommendations(profile, Math.max(needed + 4, 8));
        const fresh = result.tracks.filter(
          (t) =>
            !latestQueue.some((q) => q.videoId === t.videoId) &&
            !sessionPlayedIdsRef.current.has(t.videoId)
        );
        appendAutoFillTracks(fresh.length > 0 ? fresh : result.tracks);
      } catch {
        // non-fatal; will retry when next track finishes
      } finally {
        autoFillLockRef.current = false;
        setIsAutoFillingQueue(false);
      }
    }, 900);

    return () => clearTimeout(timer);
  }, [currentTrack, queueLength, appendAutoFillTracks, setIsAutoFillingQueue]);

  // When user switches to Video Mode while playing via native <audio>, hand off seamlessly to YouTube IFrame
  useEffect(() => {
    if (mediaMode !== "video" || !currentTrack) return;
    if (playbackMode === "youtube") return;

    const audio = audioRef.current;
    const resumeAt = audio?.currentTime || usePlayerStore.getState().currentTime || 0;
    if (audio) {
      audio.pause();
    }
    setPlaybackMode("youtube");
    setActiveInstance("YouTube Video");
    void ensureYouTubePlayer(currentTrack.videoId, resumeAt);
  }, [mediaMode, currentTrack, playbackMode, setPlaybackMode, setActiveInstance]);

  // Apply Video Captions (CC) & Quality preferences to active YouTube Player
  useEffect(() => {
    const yt = ytPlayerRef.current;
    if (!yt || !ytReadyRef.current) return;
    try {
      if (videoCaptions) {
        yt.loadModule?.("captions");
        yt.setOption?.("captions", "reload", true);
      } else {
        yt.unloadModule?.("captions");
      }
    } catch {
      // ignore
    }
  }, [videoCaptions, playbackMode, streamRequestId]);

  useEffect(() => {
    const yt = ytPlayerRef.current;
    if (!yt || !ytReadyRef.current) return;
    try {
      yt.setPlaybackQuality?.(videoQuality);
    } catch {
      // ignore
    }
  }, [videoQuality, playbackMode, streamRequestId]);

  // Dock persistent YouTube IFrame smoothly over #musi-video-stage when Video Mode is visible
  useEffect(() => {
    if (mediaMode !== "video" || !isFullPlayerOpen) {
      setVideoStageRect(null);
      return;
    }

    let rafId = 0;
    const syncRect = () => {
      const stage = document.getElementById("musi-video-stage");
      if (!stage) {
        setVideoStageRect(null);
        return;
      }
      const r = stage.getBoundingClientRect();
      if (r.width > 10 && r.height > 10) {
        setVideoStageRect({
          top: r.top,
          left: r.left,
          width: r.width,
          height: r.height,
        });
      } else {
        setVideoStageRect(null);
      }
    };

    const scheduleSync = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(syncRect);
    };

    scheduleSync();
    const interval = setInterval(syncRect, 250);
    window.addEventListener("resize", scheduleSync);
    window.addEventListener("orientationchange", scheduleSync);

    return () => {
      cancelAnimationFrame(rafId);
      clearInterval(interval);
      window.removeEventListener("resize", scheduleSync);
      window.removeEventListener("orientationchange", scheduleSync);
    };
  }, [mediaMode, isFullPlayerOpen, currentTrack]);

  // Listen for fullscreen video trigger from FullScreenPlayer
  useEffect(() => {
    const onRequestFullscreen = () => {
      const iframe = ytPlayerRef.current?.getIframe?.();
      if (!iframe) return;
      if (iframe.requestFullscreen) {
        void iframe.requestFullscreen();
      } else if (
        (iframe as unknown as { webkitRequestFullscreen?: () => void })
          .webkitRequestFullscreen
      ) {
        (iframe as unknown as { webkitRequestFullscreen: () => void }).webkitRequestFullscreen();
      }
    };
    window.addEventListener("musi-video-fullscreen", onRequestFullscreen);
    return () =>
      window.removeEventListener("musi-video-fullscreen", onRequestFullscreen);
  }, []);

  // Safety timeout: never let the loading spinner hang forever on iOS Safari if autoplay is blocked
  useEffect(() => {
    if (!isLoadingStream) return;
    const timer = setTimeout(() => {
      const state = usePlayerStore.getState();
      if (state.isLoadingStream) {
        setIsLoadingStream(false);
        // If YouTube iframe hasn't actually started playing yet, show the Play button so 1 tap starts it
        if (state.playbackMode === "youtube" && ytPlayerRef.current && ytReadyRef.current) {
          try {
            const ytState = ytPlayerRef.current.getPlayerState?.();
            if (ytState !== 1) {
              setIsPlaying(false);
            }
          } catch {
            setIsPlaying(false);
          }
        }
      }
    }, 4500);
    return () => clearTimeout(timer);
  }, [isLoadingStream, streamRequestId, setIsLoadingStream, setIsPlaying]);

  // Keep Silent Audio Anchor ONLY on non-iOS desktop browsers (on iOS Safari, playing a parent <audio>
  // steals iOS's single hardware audio session away from the YouTube <iframe> and freezes playback at 0:00!)
  useEffect(() => {
    const anchor = silentAnchorRef.current;
    if (!anchor || isIosDevice()) return;

    if (playbackMode === "youtube" && isPlaying) {
      if (!anchor.src) {
        const url = getSilentWavUrl();
        if (url) anchor.src = url;
      }
      anchor.play().catch(() => {});
    } else if (playbackMode !== "youtube") {
      anchor.pause();
    }
  }, [playbackMode, isPlaying]);

  const ensureYouTubePlayer = async (
    videoId: string,
    startSeconds?: number
  ): Promise<void> => {
    const YT = await loadYouTubeIframeAPI();
    if (!ytContainerRef.current) return;

    if (ytPlayerRef.current && ytReadyRef.current) {
      ytPlayerRef.current.setVolume(Math.round(usePlayerStore.getState().volume * 100));
      if (typeof startSeconds === "number" && startSeconds > 0) {
        ytPlayerRef.current.loadVideoById({ videoId, startSeconds });
      } else {
        ytPlayerRef.current.loadVideoById(videoId);
      }
      ytPlayerRef.current.playVideo();
      return;
    }

    await new Promise<void>((resolve, reject) => {
      try {
        if (ytContainerRef.current) {
          ytContainerRef.current.innerHTML = "";
          const mountNode = document.createElement("div");
          mountNode.style.width = "100%";
          mountNode.style.height = "100%";
          ytContainerRef.current.appendChild(mountNode);

          ytPlayerRef.current = new YT.Player(mountNode, {
            height: "100%",
            width: "100%",
            videoId,
            playerVars: {
              autoplay: 1,
              playsinline: 1,
              controls: 1,
              fs: 1,
              rel: 0,
              modestbranding: 1,
              cc_load_policy: usePlayerStore.getState().videoCaptions ? 1 : 0,
              start: startSeconds ? Math.floor(startSeconds) : 0,
              origin: window.location.origin,
            },
            events: {
              onReady: (event) => {
                ytReadyRef.current = true;
                event.target.setVolume(
                  Math.round(usePlayerStore.getState().volume * 100)
                );
                event.target.playVideo();
                resolve();
              },
              onStateChange: (event) => {
                if (usePlayerStore.getState().playbackMode !== "youtube") return;
                // 0 = ENDED, 1 = PLAYING, 2 = PAUSED, 3 = BUFFERING
                if (event.data === 1) {
                  usePlayerStore.getState().setIsPlaying(true);
                  usePlayerStore.getState().setIsLoadingStream(false);
                  usePlayerStore.getState().setError(null);
                  const dur = event.target.getDuration?.() || 0;
                  const cur = event.target.getCurrentTime?.() || 0;
                  if (dur > 0) {
                    usePlayerStore.getState().setProgress(cur, dur);
                  }
                } else if (event.data === 2) {
                  usePlayerStore.getState().setIsPlaying(false);
                } else if (event.data === 3) {
                  usePlayerStore.getState().setIsLoadingStream(true);
                } else if (event.data === 0) {
                  handleTrackEnded();
                }
              },
              onError: () => {
                if (usePlayerStore.getState().playbackMode !== "youtube") return;
                usePlayerStore
                  .getState()
                  .setError("ไม่สามารถเล่นวิดีโอนี้ได้ (เจ้าของคลิปอาจปิดการฝังวิดีโอ)");
                usePlayerStore.getState().setIsPlaying(false);
                usePlayerStore.getState().setIsLoadingStream(false);
              },
            },
          });
        }
      } catch (err) {
        reject(err);
      }
    });
  };

  // Resolve fresh stream URL via Piped first, with seamless YouTube IFrame fallback
  useEffect(() => {
    if (!currentTrack || streamRequestId === 0) return;
    const audio = audioRef.current;
    if (!audio) return;

    latestRequestIdRef.current = streamRequestId;
    let cancelled = false;

    // Record play in MongoDB history (non-blocking)
    void recordPlay(currentTrack);

    const loadAndPlay = async () => {
      setIsLoadingStream(true);
      setError(null);

      // Pause both engines before switching
      audio.pause();
      if (ytPlayerRef.current && ytReadyRef.current) {
        try {
          ytPlayerRef.current.pauseVideo();
        } catch {
          // ignore
        }
      }

      const pref = useSettingsStore.getState().playbackPreference;

      // Fast path: user explicitly chose YouTube IFrame mode
      if (pref === "youtube") {
        try {
          audio.removeAttribute("src");
          audio.load();
          setPlaybackMode("youtube");
          setActiveInstance("YouTube Player");
          await ensureYouTubePlayer(currentTrack.videoId);
          if (!cancelled && latestRequestIdRef.current === streamRequestId) {
            setIsPlaying(true);
            setIsLoadingStream(false);
          }
        } catch (ytErr) {
          if (cancelled || latestRequestIdRef.current !== streamRequestId) return;
          setError(
            ytErr instanceof Error
              ? ytErr.message
              : "ไม่สามารถเชื่อมต่อ YouTube Player ได้"
          );
          setIsPlaying(false);
          setIsLoadingStream(false);
        }
        return;
      }

      // Fast path on Auto:
      // If /api/stream already failed once in this session (e.g. Vercel datacenter IP blocked),
      // go straight to YouTube Player immediately inside the user's tap gesture so iOS Safari never blocks autoplay!
      if (pref === "auto" && localStreamBlockedRef.current) {
        try {
          audio.removeAttribute("src");
          audio.load();
          setPlaybackMode("youtube");
          setActiveInstance("YouTube Player");
          await ensureYouTubePlayer(currentTrack.videoId);
          if (!cancelled && latestRequestIdRef.current === streamRequestId) {
            setIsLoadingStream(false);
          }
        } catch (ytErr) {
          if (cancelled || latestRequestIdRef.current !== streamRequestId) return;
          setError(
            ytErr instanceof Error
              ? ytErr.message
              : "ไม่สามารถเชื่อมต่อ YouTube Player ได้"
          );
          setIsPlaying(false);
          setIsLoadingStream(false);
        }
        return;
      }

      if (pref === "auto") {
        const directUrl = `/api/stream/${encodeURIComponent(currentTrack.videoId)}`;
        setPlaybackMode("piped");
        setActiveInstance("Direct .m4a (Background Ready)");
        audio.src = directUrl;
        audio.load();

        try {
          await audio.play();
          if (!cancelled && latestRequestIdRef.current === streamRequestId) {
            setIsPlaying(true);
            setIsLoadingStream(false);
          }
        } catch {
          // If play() rejected due to autoplay or stream error, onError will fallback to Piped/YouTube
          if (!cancelled && latestRequestIdRef.current === streamRequestId) {
            setIsLoadingStream(false);
          }
        }
        return;
      }

      try {
        const resolved = await getAudioStreamUrl(currentTrack.videoId);
        if (cancelled || latestRequestIdRef.current !== streamRequestId) return;

        setPlaybackMode("piped");
        setActiveInstance(resolved.instance);
        audio.src = resolved.url;
        audio.load();

        try {
          await audio.play();
          if (!cancelled && latestRequestIdRef.current === streamRequestId) {
            setIsPlaying(true);
          }
        } catch {
          if (!cancelled && latestRequestIdRef.current === streamRequestId) {
            setIsPlaying(false);
          }
        }
        if (!cancelled && latestRequestIdRef.current === streamRequestId) {
          setIsLoadingStream(false);
        }
      } catch (pipedErr) {
        if (cancelled || latestRequestIdRef.current !== streamRequestId) return;

        // Piped Only mode
        setError(
          pipedErr instanceof Error
            ? pipedErr.message
            : "Piped API ไม่พร้อมใช้งานในขณะนี้"
        );
        setIsPlaying(false);
        setIsLoadingStream(false);
      }
    };

    void loadAndPlay();

    return () => {
      cancelled = true;
    };
  }, [
    currentTrack,
    streamRequestId,
    setActiveInstance,
    setError,
    setIsLoadingStream,
    setIsPlaying,
    setPlaybackMode,
    recordPlay,
  ]);

  // Apply Web Audio 3-band EQ + DynamicsCompressor when using native <audio>
  // IMPORTANT: Skip Web Audio MediaElementSource on iOS Safari because attaching AudioContext
  // breaks iOS Lock Screen & Background Audio playback!
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isIosDevice()) return;

    // Lazily attach Web Audio graph only when user activates a non-normal EQ preset
    if (eqPreset === "normal" && !eqGraphRef.current) return;

    try {
      if (!eqGraphRef.current && typeof window !== "undefined") {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(audio);

        const low = ctx.createBiquadFilter();
        low.type = "lowshelf";
        low.frequency.value = 85;

        const mid = ctx.createBiquadFilter();
        mid.type = "peaking";
        mid.frequency.value = 1800;
        mid.Q.value = 1.0;

        const high = ctx.createBiquadFilter();
        high.type = "highshelf";
        high.frequency.value = 4800;

        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -10;
        compressor.ratio.value = 4;

        source.connect(low);
        low.connect(mid);
        mid.connect(high);
        high.connect(compressor);
        compressor.connect(ctx.destination);

        eqGraphRef.current = { ctx, low, mid, high };
      }

      const graph = eqGraphRef.current;
      if (!graph) return;

      if (graph.ctx.state === "suspended" && isPlaying) {
        void graph.ctx.resume();
      }

      const gains = EQ_GAINS[eqPreset] ?? EQ_GAINS.normal;
      const now = graph.ctx.currentTime;
      graph.low.gain.setTargetAtTime(gains.low, now, 0.08);
      graph.mid.gain.setTargetAtTime(gains.mid, now, 0.08);
      graph.high.gain.setTargetAtTime(gains.high, now, 0.08);
    } catch {
      // Ignore Web Audio graph errors on restricted browsers
    }
  }, [eqPreset, isPlaying]);

  // Sleep Timer countdown & gentle 10-second volume fade-out
  useEffect(() => {
    if (!sleepEndTime) {
      if (preFadeVolumeRef.current !== null) {
        usePlayerStore.getState().setVolume(preFadeVolumeRef.current);
        preFadeVolumeRef.current = null;
      }
      return;
    }

    const tick = () => {
      const remainingMs = sleepEndTime - Date.now();
      const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));
      setSleepRemainingSec(remainingSec);

      // Gentle fade-out in the last 10 seconds
      if (sleepFadeOut && remainingSec <= 10 && remainingSec > 0) {
        if (preFadeVolumeRef.current === null) {
          preFadeVolumeRef.current = usePlayerStore.getState().volume;
        }
        const factor = remainingSec / 10;
        const fadedVol = Math.max(0.05, preFadeVolumeRef.current * factor);
        if (audioRef.current) audioRef.current.volume = fadedVol;
        if (ytPlayerRef.current && ytReadyRef.current) {
          try {
            ytPlayerRef.current.setVolume(Math.round(fadedVol * 100));
          } catch {
            // ignore
          }
        }
      }

      if (remainingMs <= 0) {
        // Time's up -> pause both engines
        if (audioRef.current) audioRef.current.pause();
        if (ytPlayerRef.current && ytReadyRef.current) {
          try {
            ytPlayerRef.current.pauseVideo();
          } catch {
            // ignore
          }
        }
        usePlayerStore.getState().setIsPlaying(false);
        useAmbientStore.getState().stopAll();

        // Restore original volume for the next time user hits play
        if (preFadeVolumeRef.current !== null) {
          const orig = preFadeVolumeRef.current;
          preFadeVolumeRef.current = null;
          if (audioRef.current) audioRef.current.volume = orig;
          if (ytPlayerRef.current && ytReadyRef.current) {
            try {
              ytPlayerRef.current.setVolume(Math.round(orig * 100));
            } catch {
              // ignore
            }
          }
        }
        cancelSleepTimer();
      }
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [sleepEndTime, sleepFadeOut, setSleepRemainingSec, cancelSleepTimer]);

  // Poll progress & update Lock Screen position state while playing in YouTube mode
  useEffect(() => {
    if (playbackMode !== "youtube" || !isPlaying) return;

    let ticks = 0;
    const interval = setInterval(() => {
      const yt = ytPlayerRef.current;
      if (!yt || !ytReadyRef.current) return;
      try {
        const cur = yt.getCurrentTime?.() || 0;
        const dur = yt.getDuration?.() || 0;
        setProgress(cur, dur > 0 ? dur : undefined);

        // Update Media Session position every ~1s so iOS Lock Screen progress bar stays accurate
        ticks += 1;
        if (
          ticks % 7 === 0 &&
          dur > 0 &&
          typeof navigator !== "undefined" &&
          "mediaSession" in navigator &&
          typeof navigator.mediaSession.setPositionState === "function"
        ) {
          try {
            navigator.mediaSession.setPositionState({
              duration: dur,
              playbackRate: 1,
              position: Math.min(cur, dur),
            });
          } catch {
            // ignore
          }
        }
      } catch {
        // ignore
      }
    }, 150);

    return () => clearInterval(interval);
  }, [playbackMode, isPlaying, setProgress]);

  // Respond to explicit play / pause toggles
  useEffect(() => {
    if (playCommandId === 0) return;

    if (playbackMode === "youtube") {
      const yt = ytPlayerRef.current;
      const anchor = silentAnchorRef.current;
      if (!yt || !ytReadyRef.current) return;
      try {
        if (isPlaying) {
          yt.playVideo();
          if (!isIosDevice()) anchor?.play().catch(() => {});
        } else {
          yt.pauseVideo();
          anchor?.pause();
        }
      } catch {
        // ignore
      }
      return;
    }

    const audio = audioRef.current;
    if (!audio || !audio.src) return;

    if (isPlaying) {
      audio.play().catch(() => {
        setIsPlaying(false);
      });
    } else {
      audio.pause();
    }
  }, [isPlaying, playCommandId, playbackMode, setIsPlaying]);

  // Respond to seek commands
  useEffect(() => {
    if (pendingSeekTime === null) return;

    if (playbackMode === "youtube") {
      const yt = ytPlayerRef.current;
      if (yt && ytReadyRef.current) {
        try {
          yt.seekTo(pendingSeekTime, true);
        } catch {
          // ignore
        }
      }
      clearPendingSeek();
      return;
    }

    const audio = audioRef.current;
    if (audio && Number.isFinite(pendingSeekTime)) {
      try {
        audio.currentTime = pendingSeekTime;
      } catch {
        // ignore
      }
    }
    clearPendingSeek();
  }, [pendingSeekTime, playbackMode, clearPendingSeek]);

  // Sync volume across both engines
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.volume = volume;
    }
    const yt = ytPlayerRef.current;
    if (yt && ytReadyRef.current) {
      try {
        yt.setVolume(Math.round(volume * 100));
      } catch {
        // ignore
      }
    }
  }, [volume]);

  // Media Session API for iOS Lock Screen, Control Center, and Bluetooth controls
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }

    if (!currentTrack) {
      navigator.mediaSession.metadata = null;
      return;
    }

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.author,
        album: "Musi",
        artwork: currentTrack.thumbnail
          ? [
              { src: currentTrack.thumbnail, sizes: "192x192", type: "image/jpeg" },
              { src: currentTrack.thumbnail, sizes: "512x512", type: "image/jpeg" },
            ]
          : [],
      });
    } catch {
      // ignore
    }

    const safeSetHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // ignore
      }
    };

    safeSetHandler("play", () => {
      const mode = usePlayerStore.getState().playbackMode;
      if (mode === "youtube" && ytPlayerRef.current && ytReadyRef.current) {
        if (!isIosDevice()) silentAnchorRef.current?.play().catch(() => {});
        ytPlayerRef.current.playVideo();
        setIsPlaying(true);
      } else {
        const audio = audioRef.current;
        if (audio && audio.src) {
          audio.play().then(() => setIsPlaying(true)).catch(() => {});
        }
      }
    });

    safeSetHandler("pause", () => {
      const mode = usePlayerStore.getState().playbackMode;
      if (mode === "youtube" && ytPlayerRef.current && ytReadyRef.current) {
        ytPlayerRef.current.pauseVideo();
        silentAnchorRef.current?.pause();
        setIsPlaying(false);
      } else {
        const audio = audioRef.current;
        if (audio) {
          audio.pause();
          setIsPlaying(false);
        }
      }
    });

    safeSetHandler("nexttrack", () => {
      playNext(false);
    });

    safeSetHandler("previoustrack", () => {
      playPrevious();
    });

    safeSetHandler("seekto", (details) => {
      if (typeof details.seekTime === "number") {
        seekTo(details.seekTime);
      }
    });

    safeSetHandler("seekbackward", (details) => {
      const offset = details.seekOffset ?? 10;
      const cur = usePlayerStore.getState().currentTime;
      seekTo(Math.max(0, cur - offset));
    });

    safeSetHandler("seekforward", (details) => {
      const offset = details.seekOffset ?? 10;
      const cur = usePlayerStore.getState().currentTime;
      seekTo(cur + offset);
    });
  }, [currentTrack, playNext, playPrevious, seekTo, setIsPlaying]);

  // Keep Media Session playback state updated
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    try {
      navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
    } catch {
      // ignore
    }
  }, [isPlaying]);

  const updateMediaPositionState = (audio: HTMLAudioElement) => {
    if (
      typeof navigator !== "undefined" &&
      "mediaSession" in navigator &&
      typeof navigator.mediaSession.setPositionState === "function" &&
      Number.isFinite(audio.duration) &&
      audio.duration > 0
    ) {
      try {
        navigator.mediaSession.setPositionState({
          duration: audio.duration,
          playbackRate: audio.playbackRate || 1,
          position: Math.min(audio.currentTime, audio.duration),
        });
      } catch {
        // ignore
      }
    }
  };

  return (
    <>
      <audio
        ref={audioRef}
        playsInline
        preload="auto"
        className="sr-only"
        onTimeUpdate={(e) => {
          if (usePlayerStore.getState().playbackMode !== "piped") return;
          const audio = e.currentTarget;
          setProgress(audio.currentTime, audio.duration);
          updateMediaPositionState(audio);
        }}
        onLoadedMetadata={(e) => {
          if (usePlayerStore.getState().playbackMode !== "piped") return;
          const audio = e.currentTarget;
          setProgress(audio.currentTime, audio.duration);
          updateMediaPositionState(audio);
        }}
        onPlay={() => {
          if (usePlayerStore.getState().playbackMode === "piped") {
            setIsPlaying(true);
          }
        }}
        onPause={() => {
          if (usePlayerStore.getState().playbackMode === "piped") {
            setIsPlaying(false);
          }
        }}
        onEnded={() => {
          if (usePlayerStore.getState().playbackMode === "piped") {
            handleTrackEnded();
          }
        }}
        onError={() => {
          if (usePlayerStore.getState().playbackMode !== "piped") return;
          const audio = audioRef.current;
          const track = usePlayerStore.getState().currentTrack;
          if (!audio?.src || !track) return;

          const wasLocalStream = audio.src.includes("/api/stream/");
          const fallbackToYouTube = () => {
            audio.removeAttribute("src");
            audio.load();
            setPlaybackMode("youtube");
            setActiveInstance("YouTube Player");
            void ensureYouTubePlayer(track.videoId);
          };

          if (wasLocalStream) {
            localStreamBlockedRef.current = true;
            // Try client-side Piped .m4a before falling back to YouTube IFrame
            getAudioStreamUrl(track.videoId)
              .then((resolved) => {
                if (usePlayerStore.getState().currentTrack?.videoId !== track.videoId) {
                  return;
                }
                setActiveInstance(resolved.instance);
                audio.src = resolved.url;
                audio.load();
                audio.play().catch(() => {});
              })
              .catch(fallbackToYouTube);
          } else {
            fallbackToYouTube();
          }
        }}
      />

      {/* Silent Audio Anchor: keeps iOS Lock Screen & Control Center bound to our Media Session in YouTube mode */}
      <audio
        ref={silentAnchorRef}
        loop
        playsInline
        preload="auto"
        className="sr-only"
        onPlay={() => {
          if (
            usePlayerStore.getState().playbackMode === "youtube" &&
            ytPlayerRef.current &&
            ytReadyRef.current
          ) {
            try {
              ytPlayerRef.current.playVideo();
              setIsPlaying(true);
            } catch {
              // ignore
            }
          }
        }}
        onPause={() => {
          if (
            usePlayerStore.getState().playbackMode === "youtube" &&
            ytPlayerRef.current &&
            ytReadyRef.current &&
            !document.hidden
          ) {
            try {
              ytPlayerRef.current.pauseVideo();
              setIsPlaying(false);
            } catch {
              // ignore
            }
          }
        }}
      />

      {/* Persistent YouTube IFrame container: off-screen in Audio mode, seamlessly docked over #musi-video-stage in Video mode */}
      <div
        ref={ytContainerRef}
        aria-hidden={!videoStageRect}
        style={
          videoStageRect
            ? {
                position: "fixed",
                top: `${videoStageRect.top}px`,
                left: `${videoStageRect.left}px`,
                width: `${videoStageRect.width}px`,
                height: `${videoStageRect.height}px`,
                zIndex: 55,
                borderRadius: "1.5rem",
                overflow: "hidden",
              }
            : undefined
        }
        className={
          videoStageRect
            ? "shadow-xl bg-black"
            : "fixed bottom-0 right-0 w-[200px] h-[200px] opacity-[0.01] pointer-events-none overflow-hidden -z-10"
        }
      />
    </>
  );
}
