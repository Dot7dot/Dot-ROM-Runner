export type GbaButton =
  | 'A' | 'B' | 'L' | 'R' | 'Start' | 'Select'
  | 'Up' | 'Down' | 'Left' | 'Right';

export type SpeedMultiplier = 1 | 2 | 3 | 4 | 5;

export interface EmulatorCore {
  readonly kind: 'mgba' | 'mock';

  /** 綁定 canvas 並初始化（含 FSInit）。只呼叫一次。 */
  init(canvas: HTMLCanvasElement): Promise<void>;

  /** 載入 ROM 並開始執行。gameId 用來決定 FS 內的檔名。 */
  loadRom(gameId: string, rom: Uint8Array): Promise<void>;
  quit(): Promise<void>;          // 結束遊戲、清除 FS 中暫存的 ROM
  reset(): void;

  pause(): void;
  resume(): void;
  readonly isPaused: boolean;

  /** 加速 */
  setSpeed(multiplier: SpeedMultiplier): void;
  getSpeed(): SpeedMultiplier;

  /** 輸入 */
  press(button: GbaButton): void;
  release(button: GbaButton): void;

  /** 即時存檔（slot 0 = 快速存檔，1–9 = 一般槽位） */
  saveState(slot: number): Promise<boolean>;
  loadState(slot: number): Promise<boolean>;
  deleteState(slot: number): Promise<void>;
  hasState(slot: number): boolean;

  /** 自動存檔（續玩） */
  captureAutoState(): Promise<boolean>;
  loadAutoState(): Promise<boolean>;

  /** 卡帶存檔 */
  exportBatterySave(): Uint8Array | null;
  importBatterySave(data: Uint8Array): Promise<void>;

  /** 擷取目前畫面（存檔縮圖用），回傳 PNG Blob，約 240×160 */
  captureFrame(): Promise<Blob>;

  setVolume(v: number): void;     // 0..1
  /** 將記憶體中的 FS 寫回 IndexedDB */
  sync(): Promise<void>;

  on(event: CoreEvent, cb: () => void): () => void; // 回傳 unsubscribe
}

export type CoreEvent = 'batterySaveUpdated' | 'crashed' | 'frame';
