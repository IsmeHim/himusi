"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, ListMusic, Search, Settings } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Favorites", icon: Heart },
  { href: "/search", label: "Search", icon: Search },
  { href: "/playlists", label: "Playlists", icon: ListMusic },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main navigation"
      className="fixed bottom-0 left-0 right-0 z-40 px-4 pb-[calc(0.65rem+env(safe-area-inset-bottom,0px))] pt-2 bg-gradient-to-t from-[var(--bg-main)] via-[var(--bg-main)]/95 to-transparent pointer-events-none"
    >
      <div className="max-w-md mx-auto pointer-events-auto rounded-full bg-[var(--bg-card)]/95 backdrop-blur-xl border border-[var(--border-soft)] shadow-[0_8px_28px_rgba(62,51,56,0.1)] dark:shadow-[0_8px_28px_rgba(0,0,0,0.45)] p-1.5 flex items-center justify-around">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const isActive =
            href === "/"
              ? pathname === "/"
              : pathname.startsWith(href);

          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-full text-xs font-bold transition-all active:scale-95 ${
                isActive
                  ? "bg-gradient-to-r from-[#FFE5DD] to-[#FCE0EA] dark:from-[#3C3454] dark:to-[#2D4340] text-[#D96953] dark:text-[#E0D6FF] shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon
                className={`w-4 h-4 ${
                  isActive && href === "/" ? "fill-current" : ""
                }`}
              />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
