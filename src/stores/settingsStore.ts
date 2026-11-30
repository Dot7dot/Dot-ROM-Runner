import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ControlSize = 'S' | 'M' | 'L';

export interface SettingsState {
  opacity: number; // 0.3 – 1
  size: ControlSize;
  haptics: boolean;
  volume: number; // 0 – 1
  muteOnFastForward: boolean;
  autoSaveInterval: 15 | 30 | 60;
  showFps: boolean;
  set: <K extends keyof Omit<SettingsState, 'set'>>(key: K, value: SettingsState[K]) => void;
}

export const SIZE_FACTOR: Record<ControlSize, number> = { S: 0.9, M: 1, L: 1.1 };

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      opacity: 1,
      size: 'M',
      haptics: true,
      volume: 0.8,
      muteOnFastForward: true,
      autoSaveInterval: 30,
      showFps: false,
      set: (key, value) => set({ [key]: value } as Partial<SettingsState>),
    }),
    {
      name: 'dot-rom-runner:settings',
      version: 1,
      partialize: ({ set: _set, ...rest }) => rest,
    },
  ),
);
