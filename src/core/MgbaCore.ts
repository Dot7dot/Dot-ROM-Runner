import type { CoreEvent, EmulatorCore, GbaButton, SpeedMultiplier } from './EmulatorCore';
import type { AudioUnlockable, BatteryFsAccess } from './extras';
import type { MgbaFactory, MgbaModule } from './mgba-runtime';

/** 每個 App session 只建立一次 WASM Module，所有遊戲共用。 */
let modulePromise: Promise<MgbaModule> | null = null;

async function createModule(canvas: HTMLCanvasElement): Promise<MgbaModule> {
  // mgba.js 必須與頁面同源（pthread worker 由該 script URL 啟動），且不可被 Vite 打包。
  const url = `${import.meta.env.BASE_URL}core/mgba.js`;
  const mod = (await import(/* @vite-ignore */ url)) as { default: MgbaFactory };
  const Module = await mod.default({ canvas });
  await Module.FSInit();
  Module.setCoreSettings({
    autoSaveStateEnable: true,
    autoSaveStateTimerIntervalSeconds: 30,
    restoreAutoSaveStateOnLoad: false, // 由 App 詢問使用者「要繼續上次進度嗎？」
    rewindEnable: false, // P2 再開
    audioSampleRate: 48000,
    audioBufferSize: 1024,
    timestepSync: true,
  });
  // 鍵盤由 InputBus 統一處理，避免 SDL 重複吃到按鍵
  Module.toggleInput(false);
  return Module;
}

const BUTTON_NAMES: Record<GbaButton, string> = {
  A: 'A', B: 'B', L: 'L', R: 'R', Start: 'Start', Select: 'Select',
  Up: 'Up', Down: 'Down', Left: 'Left', Right: 'Right',
};

function isBlank(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const d = ctx.getImageData(0, 0, w, h).data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] !== 0 && (d[i] | d[i + 1] | d[i + 2]) !== 0) return false;
  return true;
}

export class MgbaCore implements EmulatorCore, AudioUnlockable, BatteryFsAccess {
  readonly kind = 'mgba' as const;

  private canvas: HTMLCanvasElement | null = null;
  private M: MgbaModule | null = null;
  private paused = false;
  private speed: SpeedMultiplier = 1;
  private gameId: string | null = null;
  private romPath: string | null = null;
  private listeners: Record<CoreEvent, Set<() => void>> = {
    batterySaveUpdated: new Set(),
    crashed: new Set(),
    frame: new Set(),
  };
  private frameHooked = false;

  get isPaused() {
    return this.paused;
  }

  private get m(): MgbaModule {
    if (!this.M) throw new Error('MgbaCore not initialized');
    return this.M;
  }

  async init(canvas: HTMLCanvasElement) {
    if (this.M) return;
    this.canvas = canvas;
    modulePromise ??= createModule(canvas).catch((e) => {
      modulePromise = null;
      throw e;
    });
    this.M = await modulePromise;
    this.M.addCoreCallbacks({
      saveDataUpdatedCallback: () => this.emit('batterySaveUpdated'),
      coreCrashedCallback: () => this.emit('crashed'),
    });
  }

  private emit(e: CoreEvent) {
    this.listeners[e].forEach((cb) => cb());
  }

  on(event: CoreEvent, cb: () => void) {
    this.listeners[event].add(cb);
    if (event === 'frame' && !this.frameHooked && this.M) {
      this.frameHooked = true;
      this.M.addCoreCallbacks({ videoFrameEndedCallback: () => this.emit('frame') });
    }
    return () => {
      this.listeners[event].delete(cb);
    };
  }

  private paths() {
    return this.m.filePaths();
  }

  async loadRom(gameId: string, rom: Uint8Array) {
    const M = this.m;
    const romPath = `${this.paths().gamePath}/${gameId}.gba`;
    M.FS.writeFile(romPath, rom);
    this.romPath = romPath;
    this.gameId = gameId;
    this.speed = 1;
    M.setFastForwardMultiplier(1);
    if (!M.loadGame(romPath)) {
      this.unlinkRom();
      this.gameId = null;
      throw new Error('loadGame failed');
    }
    this.paused = false;
  }

  private unlinkRom() {
    if (!this.romPath) return;
    try {
      this.m.FS.unlink(this.romPath);
    } catch {
      /* 已不存在 */
    }
    this.romPath = null;
  }

  async quit() {
    if (!this.M || !this.gameId) return;
    this.M.quitGame();
    this.unlinkRom(); // 避免 ROM 被複製進 IDBFS
    this.gameId = null;
    this.paused = false;
    await this.M.FSSync();
  }

  reset() {
    this.m.quickReload();
  }

  pause() {
    if (!this.M) return;
    this.M.pauseGame();
    this.paused = true;
  }
  resume() {
    if (!this.M) return;
    this.M.resumeGame();
    this.paused = false;
  }

  setSpeed(multiplier: SpeedMultiplier) {
    this.speed = multiplier;
    this.m.setFastForwardMultiplier(multiplier);
  }
  getSpeed() {
    return this.speed;
  }

  press(b: GbaButton) {
    this.M?.buttonPress(BUTTON_NAMES[b]);
  }
  release(b: GbaButton) {
    this.M?.buttonUnpress(BUTTON_NAMES[b]);
  }

  private statePath(slot: number) {
    return `${this.paths().saveStatePath}/${this.gameId}.ss${slot}`;
  }

  async saveState(slot: number) {
    const ok = this.m.saveState(slot);
    if (ok) await this.m.FSSync();
    return ok;
  }
  async loadState(slot: number) {
    return this.m.loadState(slot);
  }
  async deleteState(slot: number) {
    try {
      this.m.FS.unlink(this.statePath(slot));
    } catch {
      /* 本來就沒有 */
    }
    await this.m.FSSync();
  }
  hasState(slot: number) {
    if (!this.M || !this.gameId) return false;
    try {
      return this.M.FS.analyzePath(this.statePath(slot)).exists;
    } catch {
      return false;
    }
  }

  async captureAutoState() {
    const ok = this.m.forceAutoSaveState();
    if (ok) await this.m.FSSync();
    return ok;
  }
  async loadAutoState() {
    return this.m.loadAutoSaveState();
  }

  exportBatterySave() {
    return this.M?.getSave() ?? null;
  }
  async importBatterySave(data: Uint8Array) {
    if (!this.gameId) throw new Error('no game loaded');
    await this.writeBatterySaveToFs(this.gameId, data);
  }

  private savePathFor(gameId: string) {
    return `${this.paths().savePath}/${gameId}.sav`;
  }
  async readBatterySaveFromFs(gameId: string) {
    const p = this.savePathFor(gameId);
    try {
      if (!this.m.FS.analyzePath(p).exists) return null;
      return new Uint8Array(this.m.FS.readFile(p));
    } catch {
      return null;
    }
  }
  async writeBatterySaveToFs(gameId: string, data: Uint8Array) {
    this.m.FS.writeFile(this.savePathFor(gameId), data);
    await this.m.FSSync();
  }

  async captureFrame(): Promise<Blob> {
    const canvas = this.canvas;
    if (!canvas) throw new Error('no canvas');
    // 1) 直接把 canvas 畫到 2D canvas；WebGL drawing buffer 被清掉時會是空白
    const w = 240;
    const h = 160;
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const ctx = tmp.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      try {
        ctx.drawImage(canvas, 0, 0, w, h);
        if (!isBlank(ctx, w, h)) return await new Promise<Blob>((res, rej) => tmp.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'));
      } catch {
        /* 走備援 */
      }
    }
    // 2) 備援：screenshot() 寫 PNG 到 screenshotsPath，再讀出後刪除
    return this.screenshotBlob();
  }

  private async screenshotBlob(): Promise<Blob> {
    const M = this.m;
    const dir = this.paths().screenshotsPath;
    const before = new Set(M.FS.readdir(dir));
    if (!M.screenshot()) throw new Error('screenshot failed');
    for (let i = 0; i < 20; i++) {
      const added = (M.FS.readdir(dir) as string[]).filter((n) => !before.has(n) && n !== '.' && n !== '..');
      if (added.length) {
        const p = `${dir}/${added[0]}`;
        const data = new Uint8Array(M.FS.readFile(p));
        M.FS.unlink(p);
        return new Blob([data], { type: 'image/png' });
      }
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error('screenshot file not found');
  }

  setVolume(v: number) {
    this.M?.setVolume(Math.max(0, Math.min(1, v)));
  }

  async sync() {
    await this.M?.FSSync();
  }

  unlockAudio() {
    const ctx = this.M?.SDL2?.audioContext;
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {});
  }
}
