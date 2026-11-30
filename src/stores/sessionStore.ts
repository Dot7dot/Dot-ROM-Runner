import { create } from 'zustand';
import type { EmulatorCore, SpeedMultiplier } from '../core/EmulatorCore';
import { t } from '../i18n/zh-TW';
import {
  AUTO_SLOT,
  QUICK_SLOT,
  deleteStateMeta,
  listStateMeta,
  putStateMeta,
} from '../services/saveStates';
import type { StateMetaRecord } from '../services/storage/db';
import { useSettingsStore } from './settingsStore';
import { useUiStore } from './uiStore';

export const slotName = (slot: number) =>
  slot === AUTO_SLOT ? t.states.auto : slot === QUICK_SLOT ? t.states.quick : t.states.slot(slot);

interface SessionState {
  core: EmulatorCore | null;
  gameId: string | null;
  speed: SpeedMultiplier;
  /** 上次選的加速倍率（HUD 點擊在 1× 與此值之間切換） */
  lastFastSpeed: SpeedMultiplier;
  states: Record<number, StateMetaRecord>;

  attach: (core: EmulatorCore, gameId: string) => void;
  detach: () => void;
  setSpeed: (m: SpeedMultiplier) => void;
  toggleSpeed: () => void;
  holdTurbo: (down: boolean) => void;
  applyVolume: () => void;

  refreshStates: () => Promise<void>;
  saveSlot: (slot: number) => Promise<boolean>;
  loadSlot: (slot: number) => Promise<boolean>;
  deleteSlot: (slot: number) => Promise<void>;
  captureAuto: () => Promise<void>;
}

let turboPrev: SpeedMultiplier | null = null;

export const useSessionStore = create<SessionState>((set, get) => ({
  core: null,
  gameId: null,
  speed: 1,
  lastFastSpeed: 2,
  states: {},

  attach: (core, gameId) => set({ core, gameId, speed: 1, states: {} }),
  detach: () => set({ core: null, gameId: null, speed: 1, states: {} }),

  setSpeed: (m) => {
    const { core } = get();
    core?.setSpeed(m);
    set((s) => ({ speed: m, lastFastSpeed: m > 1 ? m : s.lastFastSpeed }));
    get().applyVolume();
  },
  toggleSpeed: () => {
    const { speed, lastFastSpeed } = get();
    get().setSpeed(speed > 1 ? 1 : lastFastSpeed);
  },
  holdTurbo: (down) => {
    const { speed } = get();
    if (down && turboPrev === null) {
      turboPrev = speed;
      get().setSpeed(5);
    } else if (!down && turboPrev !== null) {
      const prev = turboPrev;
      turboPrev = null;
      get().setSpeed(prev);
    }
  },
  applyVolume: () => {
    const { core, speed } = get();
    const s = useSettingsStore.getState();
    core?.setVolume(speed > 1 && s.muteOnFastForward ? 0 : s.volume);
  },

  refreshStates: async () => {
    const { core, gameId } = get();
    if (!core || !gameId) return;
    const metas = await listStateMeta(gameId);
    const map: Record<number, StateMetaRecord> = {};
    for (const m of metas) {
      // 核心端已不存在的槽位（例如模擬核心重新整理頁面後）不顯示
      if (m.slot >= 0 && !core.hasState(m.slot)) continue;
      map[m.slot] = m;
    }
    set({ states: map });
  },

  saveSlot: async (slot) => {
    const { core, gameId } = get();
    if (!core || !gameId) return false;
    const toast = useUiStore.getState().showToast;
    const wasPaused = core.isPaused;
    core.pause();
    try {
      const thumb = await core.captureFrame();
      const ok = await core.saveState(slot);
      if (!ok) return false;
      await putStateMeta(gameId, slot, thumb);
      await core.sync();
      await get().refreshStates();
      toast(t.states.saved(slotName(slot)));
      return true;
    } finally {
      if (!wasPaused) core.resume();
    }
  },

  loadSlot: async (slot) => {
    const { core } = get();
    if (!core) return false;
    const toast = useUiStore.getState().showToast;
    if (slot !== AUTO_SLOT) await get().captureAuto(); // 讀檔前先自動存一次作為保險
    const ok = slot === AUTO_SLOT ? await core.loadAutoState() : await core.loadState(slot);
    toast(ok ? t.states.loaded(slotName(slot)) : t.states.noState);
    return ok;
  },

  deleteSlot: async (slot) => {
    const { core, gameId } = get();
    if (!core || !gameId) return;
    await core.deleteState(slot);
    await deleteStateMeta(gameId, slot);
    await get().refreshStates();
    useUiStore.getState().showToast(t.states.deleted(slotName(slot)));
  },

  captureAuto: async () => {
    const { core, gameId } = get();
    if (!core || !gameId) return;
    try {
      const thumb = await core.captureFrame();
      if (await core.captureAutoState()) await putStateMeta(gameId, AUTO_SLOT, thumb);
    } catch {
      /* 自動存檔失敗不打斷流程 */
    }
  },
}));
