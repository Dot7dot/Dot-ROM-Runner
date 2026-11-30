import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface Toast { id: number; text: string }

interface UiState {
  toast: Toast | null;
  showToast: (text: string) => void;
  menuOpen: boolean;
  stateSheetOpen: boolean;
  /** 切到背景後回來：顯示「點擊繼續」 */
  resumeOverlay: boolean;
  setMenuOpen: (v: boolean) => void;
  setStateSheetOpen: (v: boolean) => void;
  setResumeOverlay: (v: boolean) => void;
  a2hsDismissed: boolean;
  dismissA2hs: () => void;
}

let toastSeq = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      toast: null,
      showToast: (text) => {
        const id = ++toastSeq;
        clearTimeout(toastTimer);
        set({ toast: { id, text } });
        toastTimer = setTimeout(() => set((s) => (s.toast?.id === id ? { toast: null } : s)), 1800);
      },
      menuOpen: false,
      stateSheetOpen: false,
      resumeOverlay: false,
      setMenuOpen: (menuOpen) => set({ menuOpen }),
      setStateSheetOpen: (stateSheetOpen) => set({ stateSheetOpen }),
      setResumeOverlay: (resumeOverlay) => set({ resumeOverlay }),
      a2hsDismissed: false,
      dismissA2hs: () => set({ a2hsDismissed: true }),
    }),
    {
      name: 'dot-rom-runner:ui',
      partialize: (s) => ({ a2hsDismissed: s.a2hsDismissed }),
    },
  ),
);
