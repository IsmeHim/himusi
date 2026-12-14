"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpLeft, Clock, Search } from "lucide-react";

interface SearchSuggestionsProps {
  query: string;
  open: boolean;
  history?: string[];
  onSelect: (term: string) => void;
  onFill: (term: string) => void;
  onClose: () => void;
}

export function SearchSuggestions({
  query,
  open,
  history = [],
  onSelect,
  onFill,
  onClose,
}: SearchSuggestionsProps) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!open || !trimmed) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/suggestions?q=${encodeURIComponent(trimmed)}`
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { suggestions?: string[] };
        if (!cancelled && Array.isArray(data.suggestions)) {
          setSuggestions(data.suggestions);
        }
      } catch {
        if (!cancelled) setSuggestions([]);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open]);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open, onClose]);

  const trimmed = query.trim().toLowerCase();
  if (!open || !trimmed) return null;

  const matchingHistory = history
    .filter((h) => h.toLowerCase().includes(trimmed))
    .slice(0, 3);

  const historyLowerSet = new Set(matchingHistory.map((h) => h.toLowerCase()));
  const filteredLive = suggestions.filter(
    (s) => !historyLowerSet.has(s.toLowerCase())
  );

  const items: { text: string; isHistory: boolean }[] = [
    ...matchingHistory.map((text) => ({ text, isHistory: true })),
    ...filteredLive.map((text) => ({ text, isHistory: false })),
  ].slice(0, 8);

  if (items.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className="absolute left-0 right-0 top-[calc(100%+0.4rem)] z-30 rounded-3xl bg-[var(--bg-card)] border border-[var(--border-soft)] shadow-[0_14px_36px_rgba(62,51,56,0.16)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.5)] py-1.5 overflow-hidden"
    >
      {items.map(({ text, isHistory }) => (
        <div
          key={`${isHistory ? "h" : "s"}-${text}`}
          className="flex items-center hover:bg-[var(--bg-elevated)]/80 transition-colors"
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onSelect(text);
              onClose();
            }}
            className="flex items-center gap-3 flex-1 min-w-0 px-4 py-2.5 text-left cursor-pointer"
          >
            {isHistory ? (
              <Clock className="w-4 h-4 text-[#FF947E] dark:text-[#C9BDF4] shrink-0" />
            ) : (
              <Search className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
            )}
            <span className="text-xs sm:text-sm font-medium text-[var(--text-primary)] truncate">
              {text}
            </span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onFill(text)}
            aria-label={`เติมคำว่า ${text}`}
            title="เติมลงช่องค้นหา"
            className="w-9 h-9 mr-1.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ArrowUpLeft className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
