"use client";

import { useEffect, useRef } from "react";
import { getAudioStreamUrl } from "@/lib/piped";
import { usePlayerStore } from "@/store/usePlayerStore";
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

interface YTPlayer {
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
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
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayer | null>(null);
  const ytReadyRef = useRef<boolean>(false);
  const latestRequestIdRef = useRef<number>(0);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const streamRequestId = usePlayerStore((s) => s.streamRequestId);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playbackMode = usePlayerStore((s) => s.playbackMode);
  const playCommandId = usePlayerStore((s) => s.playCommandId);
  const pendingSeekTime = usePlayerStore((s) => s.pendingSeekTime);
  const volume = usePlayerStore((s) => s.volume);

  const setIsPlaying = usePlayerStore((s) => s.setIsPlaying);
  const setIsLoadingStream = usePlayerStore((s) => s.setIsLoadingStream);
  const setError = usePlayerStore((s) => s.setError);
  const setActiveInstance = usePlayerStore((s) => s.setActiveInstance);
  const setPlaybackMode = usePlayerStore((s) => s.setPlaybackMode);
  const setProgress = usePlayerStore((s) => s.setProgress);
  const clearPendingSeek = usePlayerStore((s) => s.clearPendingSeek);
  const playNext = usePlayerStore((s) => s.playNext);
  const playPrevious = usePlayerStore((s) => s.playPrevious);
  const seekTo = usePlayerStore((s) => s.seekTo);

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

  // Hydrate MongoDB favorites, playlists & history on mount
  useEffect(() => {
    void fetchFavorites();
    void fetchPlaylists();
    void fetchHistory();
  }, [fetchFavorites, fetchPlaylists, fetchHistory]);

  const ensureYouTubePlayer = async (videoId: string): Promise<void> => {
    const YT = await loadYouTubeIframeAPI();
    if (!ytContainerRef.current) return;

    if (ytPlayerRef.current && ytReadyRef.current) {
      ytPlayerRef.current.setVolume(Math.round(usePlayerStore.getState().volume * 100));
      ytPlayerRef.current.loadVideoById(videoId);
      ytPlayerRef.current.playVideo();
      return;
    }

    await new Promise<void>((resolve, reject) => {
      try {
        // Clear container before creating fresh player node
        if (ytContainerRef.current) {
          ytContainerRef.current.innerHTML = "";
          const mountNode = document.createElement("div");
          ytContainerRef.current.appendChild(mountNode);

          ytPlayerRef.current = new YT.Player(mountNode, {
            height: "200",
            width: "200",
            videoId,
            playerVars: {
              autoplay: 1,
              playsinline: 1,
              controls: 0,
              disablekb: 1,
              fs: 0,
              rel: 0,
              modestbranding: 1,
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

        // If user strictly chose Piped Only, surface the error without falling back
        if (pref === "piped") {
          setError(
            pipedErr instanceof Error
              ? pipedErr.message
              : "Piped API ไม่พร้อมใช้งานในขณะนี้"
          );
          setIsPlaying(false);
          setIsLoadingStream(false);
          return;
        }

        // Auto mode -> Tier 2: Try Direct .m4a Stream (enables iOS Lock Screen, Background Audio & EQ)
        try {
          const directUrl = `/api/stream/${encodeURIComponent(currentTrack.videoId)}`;
          const probe = await fetch(directUrl, {
            headers: { Range: "bytes=0-1" },
          });
          if (cancelled || latestRequestIdRef.current !== streamRequestId) return;

          if (probe.ok || probe.status === 206) {
            setPlaybackMode("piped");
            setActiveInstance("Direct .m4a (Background Ready)");
            audio.src = directUrl;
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
            return;
          }
        } catch {
          // Fall through to Tier 3 (YouTube IFrame)
        }

        // Tier 3: Seamless YouTube IFrame Fallback
        if (cancelled || latestRequestIdRef.current !== streamRequestId) return;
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
              : "ไม่สามารถเชื่อมต่อสตรีมเพลงได้ในขณะนี้"
          );
          setIsPlaying(false);
          setIsLoadingStream(false);
        }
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

  // Apply Web Audio 3-band EQ + DynamicsCompressor when using Piped direct <audio>
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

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

  // Poll progress while playing in YouTube fallback mode
  useEffect(() => {
    if (playbackMode !== "youtube" || !isPlaying) return;

    const interval = setInterval(() => {
      const yt = ytPlayerRef.current;
      if (!yt || !ytReadyRef.current) return;
      try {
        const cur = yt.getCurrentTime?.() || 0;
        const dur = yt.getDuration?.() || 0;
        setProgress(cur, dur > 0 ? dur : undefined);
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
      if (!yt || !ytReadyRef.current) return;
      try {
        if (isPlaying) {
          yt.playVideo();
        } else {
          yt.pauseVideo();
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
        crossOrigin="anonymous"
        playsInline
        preload="auto"
        className="hidden"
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
          if (audio?.src && track) {
            // If direct stream fails mid-load, fallback to YouTube IFrame automatically
            audio.removeAttribute("src");
            audio.load();
            setPlaybackMode("youtube");
            setActiveInstance("YouTube Player");
            void ensureYouTubePlayer(track.videoId);
          }
        }}
      />

      {/* Persistent off-screen YouTube IFrame container for seamless fallback */}
      <div
        ref={ytContainerRef}
        aria-hidden="true"
        className="fixed -bottom-[9999px] -right-[9999px] w-[200px] h-[200px] opacity-0 pointer-events-none overflow-hidden"
      />
    </>
  );
}
