import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { LevelResult } from '@/core/types/game';
import type { ZoomId } from '../render/canvasRenderer';

interface Settings {
  sound: boolean;
  /** Show the predicted trajectory overlay. */
  assistPath: boolean;
  /** Steering wheel self-centres with speed when released (real-car caster). */
  autoCenter: boolean;
  zoom: ZoomId;
}

interface ProgressState {
  results: Record<string, LevelResult>;
  settings: Settings;
  record: (r: LevelResult) => void;
  setSetting: <K extends keyof Settings>(k: K, v: Settings[K]) => void;
  reset: () => void;
}

export const useProgress = create<ProgressState>()(
  persist(
    (set) => ({
      results: {},
      settings: { sound: true, assistPath: false, autoCenter: false, zoom: 'near' },
      record: (r) =>
        set((s) => {
          const prev = s.results[r.levelId];
          const better = !prev || r.stars > prev.stars || (r.stars === prev.stars && r.timeSec < prev.timeSec);
          return better ? { results: { ...s.results, [r.levelId]: r } } : s;
        }),
      setSetting: (k, v) => set((s) => ({ settings: { ...s.settings, [k]: v } })),
      reset: () => set({ results: {} }),
    }),
    {
      name: 'siq-progress',
      version: 2,
      // v2: trajectory assist now off by default, zoom preset added
      migrate: (persisted, version) => {
        const st = persisted as ProgressState;
        if (version < 2) st.settings = { ...st.settings, assistPath: false, zoom: 'near' };
        return st;
      },
    },
  ),
);
