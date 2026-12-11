"use client";

import { create } from "zustand";

export type AmbientChannel = "rain" | "fireplace" | "ocean" | "cafe";

interface AmbientState {
  isOpen: boolean;
  volumes: Record<AmbientChannel, number>;
  setOpen: (open: boolean) => void;
  setChannelVolume: (channel: AmbientChannel, volume: number) => void;
  stopAll: () => void;
}

const INITIAL_VOLUMES: Record<AmbientChannel, number> = {
  rain: 0,
  fireplace: 0,
  ocean: 0,
  cafe: 0,
};

export const useAmbientStore = create<AmbientState>((set) => ({
  isOpen: false,
  volumes: { ...INITIAL_VOLUMES },
  setOpen: (isOpen) => set({ isOpen }),
  setChannelVolume: (channel, volume) =>
    set((state) => ({
      volumes: {
        ...state.volumes,
        [channel]: Math.max(0, Math.min(1, volume)),
      },
    })),
  stopAll: () => set({ volumes: { ...INITIAL_VOLUMES } }),
}));
