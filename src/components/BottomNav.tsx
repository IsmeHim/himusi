"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, ListMusic, Search, Settings, Tv } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Heart },
  { href: "/search", label: "Search", icon: Search },
  { href: "/channels", label: "Watch", icon: Tv },
  { href: "/playlists", label: "Playlists", icon: ListMusic },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main navigation"
      className="fixed bottom-0 left-0 right-0 z-40 px-3 pb-[calc(0.55rem+env(safe-area-inset-bottom,0px))] pt-2 bg-gradient-to-t from-[var(--bg-main)] via-[var(--bg-main)]/95 to-transparent pointer-events-none"
    >
      <div className="max-w-md mx-auto pointer-events-auto rounded-[1.75rem] bg-[var(--bg-card)]/95 backdrop-blur-xl border border-[var(--border-soft)] shadow-[0_8px_28px_rgba(62,51,56,0.1)] dark:shadow-[0_8px_28px_rgba(0,0,0,0.45)] p-1.5 grid grid-cols-5 gap-1">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const isActive =
            href === "/"
              ? pathname === "/"
              : href === "/channels"
              ? pathname.startsWith("/channels") ||
                pathname.startsWith("/watch") ||
                pathname.startsWith("/channel/")
              : pathname.startsWith(href);

          return (
            <Link
              key={href}
              href={href}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 px-1 rounded-2xl transition-all active:scale-95 min-w-0 ${
                isActive
                  ? "bg-gradient-to-br from-[#FFE5DD] to-[#FCE0EA] dark:from-[#3C3454] dark:to-[#2D4340] text-[#D96953] dark:text-[#E0D6FF] shadow-2xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon
                className={`w-[18px] h-[18px] shrink-0 ${
                  isActive && href === "/" ? "fill-current" : ""
                }`}
              />
              <span className="text-[10px] font-bold leading-tight truncate max-w-full">
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
