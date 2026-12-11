"use client";

export function SoundWave({
  playing = true,
  className = "",
}: {
  playing?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-end gap-[3px] h-4 ${className}`}
      aria-hidden="true"
    >
      <span
        className={`w-[3px] rounded-full bg-current origin-bottom ${
          playing ? "h-full animate-wave-1" : "h-1.5 opacity-60"
        }`}
      />
      <span
        className={`w-[3px] rounded-full bg-current origin-bottom ${
          playing ? "h-full animate-wave-2" : "h-2.5 opacity-60"
        }`}
      />
      <span
        className={`w-[3px] rounded-full bg-current origin-bottom ${
          playing ? "h-full animate-wave-3" : "h-1.5 opacity-60"
        }`}
      />
    </span>
  );
}
