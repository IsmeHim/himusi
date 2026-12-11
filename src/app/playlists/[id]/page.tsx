"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ListMusic,
  Play,
  Search,
  Shuffle,
  Trash2,
} from "lucide-react";
import type { PlaylistDoc } from "@/types/music";
import { useLibraryStore } from "@/store/useLibraryStore";
import { usePlayerStore } from "@/store/usePlayerStore";
import { TrackCard } from "@/components/TrackCard";

export default function PlaylistDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id;

  const playlists = useLibraryStore((s) => s.playlists);
  const removeTrackFromPlaylist = useLibraryStore((s) => s.removeTrackFromPlaylist);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);
  const playQueue = usePlayerStore((s) => s.playQueue);

  const [fetchedPlaylist, setFetchedPlaylist] = useState<PlaylistDoc | null>(null);
  const [loading, setLoading] = useState(true);

  const storePlaylist = playlists.find((p) => p._id === id);
  const playlist = storePlaylist ?? fetchedPlaylist;

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/playlists/${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!cancelled && res.ok && data.playlist) {
          setFetchedPlaylist(data.playlist);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const handleDeletePlaylist = async () => {
    if (!playlist) return;
    if (!window.confirm(`ต้องการลบเพลย์ลิสต์ "${playlist.name}" ใช่ไหม?`)) {
      return;
    }
    const ok = await deletePlaylist(playlist._id);
    if (ok) {
      router.push("/playlists");
    }
  };

  if (loading && !playlist) {
    return (
      <div className="space-y-4 pt-2">
        <div className="h-44 rounded-[2rem] bg-[var(--bg-card)] animate-pulse" />
        <div className="h-20 rounded-3xl bg-[var(--bg-card)] animate-pulse" />
        <div className="h-20 rounded-3xl bg-[var(--bg-card)] animate-pulse" />
      </div>
    );
  }

  if (!playlist) {
    return (
      <div className="pt-8 text-center space-y-4">
        <p className="font-bold text-[var(--text-primary)]">ไม่พบเพลย์ลิสต์นี้</p>
        <Link
          href="/playlists"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] text-sm font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>กลับไปหน้าเพลย์ลิสต์</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Back Bar */}
      <div className="flex items-center justify-between pt-2">
        <Link
          href="/playlists"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] text-xs font-bold text-[var(--text-primary)] active:scale-95 transition-transform"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>เพลย์ลิสต์</span>
        </Link>

        <button
          type="button"
          onClick={() => void handleDeletePlaylist()}
          aria-label="Delete playlist"
          className="w-10 h-10 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] text-[var(--text-secondary)] hover:text-[#DF5D67] flex items-center justify-center active:scale-90 transition-all cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* Playlist Banner */}
      <section className="rounded-[2rem] p-6 bg-gradient-to-br from-[#FFE5DD] via-[#F9E3F0] to-[#D8F3E9] dark:from-[#342D4A] dark:via-[#2C263C] dark:to-[#243B3A] border border-white/60 dark:border-white/10 space-y-5">
        <div className="flex items-center gap-4">
          <div className="w-20 h-20 rounded-3xl bg-white/75 dark:bg-white/10 overflow-hidden flex items-center justify-center shrink-0 shadow-sm">
            {playlist.tracks[0]?.thumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={playlist.tracks[0].thumbnail}
                alt={playlist.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <ListMusic className="w-8 h-8 text-[#E6745E] dark:text-[#C9BDF4]" />
            )}
          </div>

          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-[#3E3338] dark:text-[#F6F1F8] truncate">
              {playlist.name}
            </h1>
            {playlist.description && (
              <p className="text-xs text-[#6E5C64] dark:text-[#B9B0CA] mt-0.5">
                {playlist.description}
              </p>
            )}
            <p className="text-xs font-bold text-[#D96953] dark:text-[#C9BDF4] mt-1.5">
              {playlist.tracks.length}{" "}
              {playlist.tracks.length === 1 ? "song" : "songs"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={playlist.tracks.length === 0}
            onClick={() => playQueue(playlist.tracks, 0, false)}
            className="flex-1 py-3 px-5 rounded-full bg-gradient-to-r from-[#FF947E] to-[#F5A9C1] dark:from-[#C9BDF4] dark:to-[#9FE2CB] text-white dark:text-[#1E1C26] text-sm font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-45 active:scale-95 transition-transform cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Play All</span>
          </button>

          <button
            type="button"
            disabled={playlist.tracks.length === 0}
            onClick={() => playQueue(playlist.tracks, 0, true)}
            className="py-3 px-5 rounded-full bg-white/85 dark:bg-[#1E1C26]/70 text-[#3E3338] dark:text-[#F6F1F8] text-sm font-bold flex items-center gap-2 disabled:opacity-45 active:scale-95 transition-transform cursor-pointer"
          >
            <Shuffle className="w-4 h-4" />
            <span>Shuffle</span>
          </button>
        </div>
      </section>

      {/* Tracks List */}
      {playlist.tracks.length === 0 ? (
        <div className="rounded-[2rem] bg-[var(--bg-card)] border border-[var(--border-soft)] p-8 text-center space-y-3">
          <p className="font-bold text-[var(--text-primary)]">
            เพลย์ลิสต์นี้ยังว่างอยู่
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            ไปค้นหาเพลงแล้วกดปุ่ม + เพื่อเพิ่มลงในเพลย์ลิสต์นี้ได้เลย
          </p>
          <Link
            href="/search"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#FFE5DD] dark:bg-[#3A3352] text-[#D96953] dark:text-[#E0D6FF] text-sm font-bold active:scale-95 transition-transform"
          >
            <Search className="w-4 h-4" />
            <span>ไปค้นหาเพลง</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-2.5">
          {playlist.tracks.map((track) => (
            <TrackCard
              key={track.videoId}
              track={track}
              queue={playlist.tracks}
              onRemove={() =>
                void removeTrackFromPlaylist(playlist._id, track.videoId)
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
