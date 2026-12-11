"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, ListMusic, Loader2, Play, Plus, Trash2 } from "lucide-react";
import { useLibraryStore } from "@/store/useLibraryStore";
import { usePlayerStore } from "@/store/usePlayerStore";
import { fetchPipedPlaylist } from "@/lib/piped";

const COLOR_STYLES: Record<string, string> = {
  peach: "from-[#FFD9CE] to-[#FFB5A7] dark:from-[#4C363C] dark:to-[#614147]",
  mint: "from-[#D4F3E8] to-[#A8DFCD] dark:from-[#28423E] dark:to-[#325750]",
  pink: "from-[#FCE0EA] to-[#F8C4D4] dark:from-[#4B3146] dark:to-[#5D3B55]",
  lavender: "from-[#E6E0FC] to-[#C9BDF4] dark:from-[#383154] dark:to-[#4A406E]",
  butter: "from-[#FFF1C9] to-[#FBDFA2] dark:from-[#4A412F] dark:to-[#5F5239]",
};

const COLOR_OPTIONS = ["peach", "mint", "pink", "lavender", "butter"] as const;

export default function PlaylistsPage() {
  const playlists = useLibraryStore((s) => s.playlists);
  const loadingPlaylists = useLibraryStore((s) => s.loadingPlaylists);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const importPlaylist = useLibraryStore((s) => s.importPlaylist);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);
  const playQueue = usePlayerStore((s) => s.playQueue);

  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importUrl, setImportUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [coverColor, setCoverColor] = useState<string>("peach");
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    const created = await createPlaylist(name.trim(), description.trim(), coverColor);
    if (created) {
      setName("");
      setDescription("");
      setShowCreate(false);
    }
    setSubmitting(false);
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importUrl.trim() || importing) return;
    setImporting(true);
    setImportError(null);
    try {
      const fetched = await fetchPipedPlaylist(importUrl.trim());
      const saved = await importPlaylist(fetched.name, fetched.tracks, "mint");
      if (saved) {
        setImportUrl("");
        setShowImport(false);
      } else {
        setImportError("บันทึกเพลย์ลิสต์ลงฐานข้อมูลไม่สำเร็จ");
      }
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "ไม่สามารถนำเข้าเพลย์ลิสต์ได้"
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 pt-2">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            เพลย์ลิสต์
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            จัดกลุ่มเพลงโปรดตามอารมณ์ของคุณ
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowImport((prev) => !prev);
              setShowCreate(false);
            }}
            className="px-3.5 py-2.5 rounded-full bg-[#E2F5EE] dark:bg-[#273E3C] text-[#42987B] dark:text-[#9FE2CB] text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">นำเข้า YT</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowCreate((prev) => !prev);
              setShowImport(false);
            }}
            className="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#FF9E8A] to-[#F5A9C1] dark:from-[#C9BDF4] dark:to-[#9FE2CB] text-white dark:text-[#1E1C26] text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm active:scale-95 transition-transform cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>สร้างใหม่</span>
          </button>
        </div>
      </header>

      {/* Import YouTube Playlist Form */}
      {showImport && (
        <form
          onSubmit={handleImport}
          className="rounded-3xl bg-[var(--bg-card)] border border-[#A8DFCD]/60 dark:border-[#9FE2CB]/30 p-5 shadow-sm space-y-3.5"
        >
          <div>
            <p className="text-sm font-bold text-[var(--text-primary)]">
              นำเข้าเพลย์ลิสต์จาก YouTube
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              วางลิงก์ YouTube Playlist (แบบ Public / Unlisted) เพื่อดึงเพลงทั้งหมดมาเก็บไว้ในแอป
            </p>
          </div>
          <input
            type="text"
            value={importUrl}
            onChange={(e) => setImportUrl(e.target.value)}
            placeholder="https://www.youtube.com/playlist?list=PL..."
            required
            className="w-full rounded-2xl bg-[var(--bg-elevated)] px-4 py-3 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none focus:ring-2 focus:ring-[#A8DFCD]"
          />
          {importError && (
            <p className="text-xs text-[#D95B66]">{importError}</p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="px-4 py-2 rounded-full text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={!importUrl.trim() || importing}
              className="px-5 py-2 rounded-full bg-gradient-to-r from-[#7ACBB1] to-[#9FE2CB] text-[#1E1C26] text-xs font-bold flex items-center gap-1.5 disabled:opacity-45 active:scale-95 transition-transform cursor-pointer"
            >
              {importing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>กำลังดึงเพลง...</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>นำเข้าเพลย์ลิสต์</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Create Playlist Form */}
      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] p-5 shadow-sm space-y-4"
        >
          <div className="space-y-2.5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="ชื่อเพลย์ลิสต์ (เช่น Lo-fi อ่านหนังสือ, ขับรถชิลๆ)"
              required
              className="w-full rounded-2xl bg-[var(--bg-elevated)] px-4 py-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none focus:ring-2 focus:ring-[#FFB5A7] dark:focus:ring-[#C9BDF4]"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="คำอธิบายสั้นๆ (ไม่บังคับ)"
              className="w-full rounded-2xl bg-[var(--bg-elevated)] px-4 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none focus:ring-2 focus:ring-[#FFB5A7] dark:focus:ring-[#C9BDF4]"
            />
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              {COLOR_OPTIONS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setCoverColor(color)}
                  aria-label={`Select ${color} theme`}
                  className={`w-7 h-7 rounded-full bg-gradient-to-br ${COLOR_STYLES[color]} transition-transform cursor-pointer ${
                    coverColor === color
                      ? "scale-115 ring-2 ring-offset-2 ring-[#3E3338] dark:ring-white ring-offset-[var(--bg-card)]"
                      : "opacity-75 hover:opacity-100"
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-full text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={!name.trim() || submitting}
                className="px-5 py-2 rounded-full bg-[#3E3338] dark:bg-[#F6F1F8] text-white dark:text-[#1E1C26] text-xs font-bold disabled:opacity-40 active:scale-95 transition-transform cursor-pointer"
              >
                {submitting ? "กำลังสร้าง..." : "บันทึกเพลย์ลิสต์"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Playlists Grid */}
      {loadingPlaylists && playlists.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-36 rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] animate-pulse"
            />
          ))}
        </div>
      ) : playlists.length === 0 ? (
        <div className="rounded-[2rem] bg-[var(--bg-card)] border border-[var(--border-soft)] p-8 text-center space-y-3">
          <div className="w-16 h-16 mx-auto rounded-full bg-[#E8F8F2] dark:bg-[#273E3C] flex items-center justify-center text-[#55B293] dark:text-[#9FE2CB]">
            <ListMusic className="w-7 h-7" />
          </div>
          <p className="font-bold text-[var(--text-primary)]">
            ยังไม่มีเพลย์ลิสต์ส่วนตัว
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            กดปุ่ม &ldquo;สร้างใหม่&rdquo; ด้านบนเพื่อเริ่มจัดคอลเลกชันเพลงของคุณ
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {playlists.map((pl) => {
            const gradient =
              COLOR_STYLES[pl.coverColor || "peach"] || COLOR_STYLES.peach;
            const firstThumb = pl.tracks[0]?.thumbnail;

            return (
              <div
                key={pl._id}
                className="group relative rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] p-4 flex flex-col justify-between gap-4 hover:shadow-md transition-all"
              >
                <Link
                  href={`/playlists/${pl._id}`}
                  className="flex items-start gap-3.5 active:scale-[0.98] transition-transform"
                >
                  <div
                    className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${gradient} overflow-hidden flex items-center justify-center shrink-0 shadow-xs`}
                  >
                    {firstThumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={firstThumb}
                        alt={pl.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ListMusic className="w-6 h-6 text-[#3E3338]/70 dark:text-white/80" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h2 className="font-bold text-base text-[var(--text-primary)] truncate">
                      {pl.name}
                    </h2>
                    {pl.description && (
                      <p className="text-xs text-[var(--text-secondary)] line-clamp-1 mt-0.5">
                        {pl.description}
                      </p>
                    )}
                    <p className="text-xs font-semibold text-[#D96953] dark:text-[#C9BDF4] mt-1.5">
                      {pl.tracks.length} {pl.tracks.length === 1 ? "song" : "songs"}
                    </p>
                  </div>
                </Link>

                <div className="flex items-center justify-between pt-1 border-t border-[var(--border-soft)]">
                  <button
                    type="button"
                    disabled={pl.tracks.length === 0}
                    onClick={() => playQueue(pl.tracks, 0, false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--bg-elevated)] text-xs font-bold text-[var(--text-primary)] disabled:opacity-40 active:scale-95 transition-transform cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>เล่นเลย</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`ลบเพลย์ลิสต์ "${pl.name}" ใช่ไหม?`)) {
                        void deletePlaylist(pl._id);
                      }
                    }}
                    aria-label="Delete playlist"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[#FFE6E6] dark:hover:bg-[#492C33] hover:text-[#DF5D67] active:scale-90 transition-all cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
