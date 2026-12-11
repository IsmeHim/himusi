"use client";

import { useEffect, useRef } from "react";
import { CloudRain, Coffee, Flame, VolumeX, Waves, X } from "lucide-react";
import {
  useAmbientStore,
  type AmbientChannel,
} from "@/store/useAmbientStore";

interface ChannelNodes {
  gain: GainNode;
  source: AudioBufferSourceNode;
  lfo?: OscillatorNode;
}

const CHANNELS: {
  id: AmbientChannel;
  label: string;
  sub: string;
  icon: typeof CloudRain;
  tint: string;
}[] = [
  {
    id: "rain",
    label: "เสียงฝนตก (Rain)",
    sub: "ฝนพรำนุ่มๆ ผ่อนคลาย",
    icon: CloudRain,
    tint: "from-[#D4F3E8] to-[#A8DFCD] text-[#2F7D63]",
  },
  {
    id: "fireplace",
    label: "กองไฟอุ่นๆ (Fireplace)",
    sub: "เสียงไฟปะทุเบาๆ อบอุ่น",
    icon: Flame,
    tint: "from-[#FFE2D6] to-[#FFB5A7] text-[#C65B47]",
  },
  {
    id: "ocean",
    label: "คลื่นทะเล (Ocean)",
    sub: "คลื่นซัดเข้าฝั่งเป็นจังหวะ",
    icon: Waves,
    tint: "from-[#DCEEFF] to-[#B7D7FA] text-[#3B6EA5]",
  },
  {
    id: "cafe",
    label: "คาเฟ่ยามบ่าย (Café)",
    sub: "เสียงบรรยากาศร้านกาแฟละมุนๆ",
    icon: Coffee,
    tint: "from-[#F7E4C8] to-[#E9C89B] text-[#8A6132]",
  },
];

function createNoiseBuffer(
  ctx: AudioContext,
  type: "pink" | "brown" | "crackle",
  seconds = 4
): AudioBuffer {
  const length = ctx.sampleRate * seconds;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  if (type === "pink") {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
      b6 = white * 0.115926;
    }
  } else if (type === "brown") {
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 1.8;
    }
  } else {
    // Warm rumble + occasional soft fireplace crackles
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.03 * white) / 1.03;
      const pop = Math.random() > 0.9992 ? (Math.random() * 0.9 - 0.45) : 0;
      data[i] = lastOut * 1.6 + pop;
    }
  }

  return buffer;
}

/**
 * Persistent Web Audio API Ambient Sound Engine + Cozy Mixer Modal.
 */
export function AmbientMixer() {
  const isOpen = useAmbientStore((s) => s.isOpen);
  const volumes = useAmbientStore((s) => s.volumes);
  const setOpen = useAmbientStore((s) => s.setOpen);
  const setChannelVolume = useAmbientStore((s) => s.setChannelVolume);
  const stopAll = useAmbientStore((s) => s.stopAll);

  const ctxRef = useRef<AudioContext | null>(null);
  const nodesRef = useRef<Partial<Record<AmbientChannel, ChannelNodes>>>({});

  useEffect(() => {
    const anyActive = Object.values(volumes).some((v) => v > 0);
    if (!anyActive && !ctxRef.current) return;

    if (anyActive && !ctxRef.current && typeof window !== "undefined") {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      ctxRef.current = new AudioCtx();
    }

    const ctx = ctxRef.current;
    if (!ctx) return;

    if (anyActive && ctx.state === "suspended") {
      void ctx.resume();
    }

    const ensureChannel = (id: AmbientChannel): ChannelNodes => {
      const existing = nodesRef.current[id];
      if (existing) return existing;

      const source = ctx.createBufferSource();
      source.loop = true;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      if (id === "rain") {
        source.buffer = createNoiseBuffer(ctx, "pink", 4);
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 1100;
        filter.Q.value = 0.5;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
      } else if (id === "fireplace") {
        source.buffer = createNoiseBuffer(ctx, "crackle", 4);
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 650;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
      } else if (id === "ocean") {
        source.buffer = createNoiseBuffer(ctx, "brown", 6);
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 420;

        const waveGain = ctx.createGain();
        waveGain.gain.value = 0.55;

        const lfo = ctx.createOscillator();
        lfo.type = "sine";
        lfo.frequency.value = 0.12;
        const lfoDepth = ctx.createGain();
        lfoDepth.gain.value = 0.35;

        lfo.connect(lfoDepth);
        lfoDepth.connect(waveGain.gain);
        lfo.start();

        source.connect(filter);
        filter.connect(waveGain);
        waveGain.connect(gain);
        gain.connect(ctx.destination);

        source.start();
        const created: ChannelNodes = { gain, source, lfo };
        nodesRef.current[id] = created;
        return created;
      } else {
        // cafe
        source.buffer = createNoiseBuffer(ctx, "pink", 5);
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 500;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
      }

      source.start();
      const created: ChannelNodes = { gain, source };
      nodesRef.current[id] = created;
      return created;
    };

    const now = ctx.currentTime;
    (Object.keys(volumes) as AmbientChannel[]).forEach((ch) => {
      const target = volumes[ch];
      if (target > 0) {
        const node = ensureChannel(ch);
        node.gain.gain.setTargetAtTime(target * 0.45, now, 0.15);
      } else if (nodesRef.current[ch]) {
        nodesRef.current[ch]!.gain.gain.setTargetAtTime(0, now, 0.15);
      }
    });
  }, [volumes]);

  const activeCount = Object.values(volumes).filter((v) => v > 0).length;

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-[2rem] bg-[var(--bg-card)] border border-[var(--border-soft)] p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#A8DFCD] to-[#FFB5A7] flex items-center justify-center text-white shadow-xs">
              <CloudRain className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Ambient Sound Mixer
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                ผสมเสียงบรรยากาศคลอไปกับเพลง (ใช้ได้ออฟไลน์)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close ambient mixer"
            className="w-9 h-9 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] active:scale-90 transition-transform cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          {CHANNELS.map(({ id, label, sub, icon: Icon, tint }) => {
            const val = volumes[id];
            return (
              <div
                key={id}
                className="rounded-2xl bg-[var(--bg-elevated)]/70 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-xl bg-gradient-to-br ${tint} flex items-center justify-center shrink-0`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[var(--text-primary)]">
                        {label}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {sub}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold tabular-nums text-[var(--text-secondary)] w-9 text-right">
                    {Math.round(val * 100)}%
                  </span>
                </div>

                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={val}
                  onChange={(e) => setChannelVolume(id, Number(e.target.value))}
                  aria-label={label}
                  className="w-full cozy-slider"
                  style={{
                    background: `linear-gradient(to right, var(--accent-secondary) ${val * 100}%, var(--bg-card) ${val * 100}%)`,
                    borderRadius: "9999px",
                    height: "7px",
                  }}
                />
              </div>
            );
          })}
        </div>

        {activeCount > 0 && (
          <button
            type="button"
            onClick={stopAll}
            className="w-full py-2.5 rounded-full bg-[#FFE6E6] dark:bg-[#492C33] text-[#D95B66] dark:text-[#FFB3BC] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
          >
            <VolumeX className="w-4 h-4" />
            <span>ปิดเสียงบรรยากาศทั้งหมด</span>
          </button>
        )}
      </div>
    </div>
  );
}
