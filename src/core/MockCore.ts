import type { CoreEvent, EmulatorCore, GbaButton, SpeedMultiplier } from './EmulatorCore';

type MockState = { frame: number; px: number; py: number };

const W = 240;
const H = 160;

/** 假核心：畫測試圖、依速度跑 frame counter，供 UI 開發與 E2E 使用。 */
export class MockCore implements EmulatorCore {
  readonly kind = 'mock' as const;

  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private raf = 0;
  private paused = false;
  private running = false;
  private speed: SpeedMultiplier = 1;
  private volume = 1;
  private frame = 0;
  private lastTs = 0;
  private acc = 0;
  private pressed = new Set<GbaButton>();
  /** 以 gameId 分組、存在記憶體中（頁面存活期間內，跨遊玩階段保留）。 */
  private static memory = new Map<string, { states: Map<number, MockState>; auto: MockState | null }>();
  private gameId = '';
  private listeners: Record<CoreEvent, Set<() => void>> = {
    batterySaveUpdated: new Set(),
    crashed: new Set(),
    frame: new Set(),
  };
  private px = 100;
  private py = 70;
  private title = '';

  get isPaused() {
    return this.paused;
  }

  async init(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    canvas.width = W;
    canvas.height = H;
    this.ctx = canvas.getContext('2d');
    this.drawFrame();
  }

  private get mem() {
    let m = MockCore.memory.get(this.gameId);
    if (!m) {
      m = { states: new Map(), auto: null };
      MockCore.memory.set(this.gameId, m);
    }
    return m;
  }

  async loadRom(gameId: string, _rom: Uint8Array) {
    this.gameId = gameId;
    this.title = gameId.slice(0, 8).toUpperCase();
    this.frame = 0;
    this.px = 100;
    this.py = 70;
    this.paused = false;
    this.running = true;
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  async quit() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.pressed.clear();
  }

  reset() {
    this.frame = 0;
    this.px = 100;
    this.py = 70;
  }

  pause() {
    this.paused = true;
  }
  resume() {
    this.paused = false;
    this.lastTs = performance.now();
  }

  setSpeed(m: SpeedMultiplier) {
    this.speed = m;
  }
  getSpeed() {
    return this.speed;
  }

  press(b: GbaButton) {
    this.pressed.add(b);
  }
  release(b: GbaButton) {
    this.pressed.delete(b);
  }

  private snap() {
    return { frame: this.frame, px: this.px, py: this.py };
  }
  private restore(s: { frame: number; px: number; py: number }) {
    this.frame = s.frame;
    this.px = s.px;
    this.py = s.py;
    this.drawFrame();
  }

  async saveState(slot: number) {
    this.mem.states.set(slot, this.snap());
    return true;
  }
  async loadState(slot: number) {
    const s = this.mem.states.get(slot);
    if (!s) return false;
    this.restore(s);
    return true;
  }
  async deleteState(slot: number) {
    this.mem.states.delete(slot);
  }
  hasState(slot: number) {
    return this.mem.states.has(slot);
  }

  async captureAutoState() {
    this.mem.auto = this.snap();
    return true;
  }
  async loadAutoState() {
    const a = this.mem.auto;
    if (!a) return false;
    this.restore(a);
    return true;
  }

  exportBatterySave() {
    return null;
  }
  async importBatterySave(_data: Uint8Array) {}

  captureFrame(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      if (!this.canvas) return reject(new Error('no canvas'));
      this.drawFrame();
      this.canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png');
    });
  }

  setVolume(v: number) {
    this.volume = v;
  }
  async sync() {}

  on(event: CoreEvent, cb: () => void) {
    this.listeners[event].add(cb);
    return () => {
      this.listeners[event].delete(cb);
    };
  }

  private emit(e: CoreEvent) {
    this.listeners[e].forEach((cb) => cb());
  }

  private loop = (ts: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(ts - this.lastTs, 100);
    this.lastTs = ts;
    if (this.paused) return;
    // 60 fps 基準；加速時每秒跑 60*speed 個 frame
    this.acc += (dt / (1000 / 60)) * this.speed;
    let steps = Math.floor(this.acc);
    this.acc -= steps;
    steps = Math.min(steps, 20);
    for (let i = 0; i < steps; i++) this.step();
    if (steps > 0) {
      this.drawFrame();
      this.emit('frame');
    }
  };

  private step() {
    this.frame++;
    const p = this.pressed;
    const v = 1.5;
    if (p.has('Left')) this.px -= v;
    if (p.has('Right')) this.px += v;
    if (p.has('Up')) this.py -= v;
    if (p.has('Down')) this.py += v;
    this.px = Math.max(0, Math.min(W - 16, this.px));
    this.py = Math.max(24, Math.min(H - 16, this.py));
  }

  private drawFrame() {
    const c = this.ctx;
    if (!c) return;
    // 背景漸層
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1b2a5c');
    g.addColorStop(0.55, '#5b3b8c');
    g.addColorStop(1, '#e0638a');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    // 像素格線
    c.fillStyle = 'rgba(255,255,255,0.05)';
    for (let x = 0; x < W; x += 16) c.fillRect(x, 0, 1, H);
    for (let y = 0; y < H; y += 16) c.fillRect(0, y, W, 1);
    // 地面
    c.fillStyle = '#2a1d4a';
    c.fillRect(0, H - 12, W, 12);
    c.fillStyle = '#3d2a6b';
    for (let x = -(this.frame % 16); x < W; x += 16) c.fillRect(x, H - 12, 8, 4);
    // 移動方塊（自動彈跳 + 方向鍵可操控）
    const bx = (Math.sin(this.frame / 30) * 0.5 + 0.5) * (W - 20);
    c.fillStyle = '#ffd166';
    c.fillRect(Math.round(bx), 34 + (this.frame % 2), 12, 12);
    // 玩家方塊
    c.fillStyle = '#06d6a0';
    c.fillRect(Math.round(this.px), Math.round(this.py), 16, 16);
    c.fillStyle = '#073b2f';
    c.fillRect(Math.round(this.px) + 3, Math.round(this.py) + 4, 3, 3);
    c.fillRect(Math.round(this.px) + 10, Math.round(this.py) + 4, 3, 3);
    // HUD 文字
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.fillRect(0, 0, W, 24);
    c.font = 'bold 9px monospace';
    c.textBaseline = 'top';
    c.fillStyle = '#fff';
    c.fillText(`MOCK ${this.title}  FRAME ${String(this.frame).padStart(6, '0')}`, 4, 3);
    c.fillStyle = '#ffd166';
    c.fillText(`SPEED ${this.speed}x${this.paused ? '  PAUSED' : ''}  VOL ${Math.round(this.volume * 100)}`, 4, 13);
    // 按鍵顯示
    const keys: GbaButton[] = ['Up', 'Down', 'Left', 'Right', 'A', 'B', 'L', 'R', 'Select', 'Start'];
    const label: Record<GbaButton, string> = {
      Up: '↑', Down: '↓', Left: '←', Right: '→', A: 'A', B: 'B', L: 'L', R: 'R', Select: 'SEL', Start: 'STA',
    };
    let x = 4;
    c.font = 'bold 8px monospace';
    for (const k of keys) {
      const on = this.pressed.has(k);
      const w = label[k].length * 6 + 6;
      c.fillStyle = on ? '#ff5a5f' : 'rgba(255,255,255,0.18)';
      c.fillRect(x, H - 11, w, 9);
      c.fillStyle = on ? '#fff' : 'rgba(255,255,255,0.6)';
      c.fillText(label[k], x + 3, H - 10);
      x += w + 2;
    }
  }
}
