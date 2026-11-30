import type { EmulatorCore } from './EmulatorCore';

/** MgbaCore 專屬的附加能力（EmulatorCore 介面之外），UI 透過這些 type guard 使用，不直接碰 Module。 */
export interface AudioUnlockable {
  /** iOS：必須在使用者手勢中呼叫以 resume AudioContext */
  unlockAudio(): void;
}

export interface BatteryFsAccess {
  /** 不需要正在執行遊戲：直接從 FS 讀 `${savePath}/${gameId}.sav` */
  readBatterySaveFromFs(gameId: string): Promise<Uint8Array | null>;
  /** 不需要正在執行遊戲：寫入 `${savePath}/${gameId}.sav` 並 sync */
  writeBatterySaveToFs(gameId: string, data: Uint8Array): Promise<void>;
}

export const canUnlockAudio = (c: EmulatorCore): c is EmulatorCore & AudioUnlockable =>
  typeof (c as Partial<AudioUnlockable>).unlockAudio === 'function';

export const hasBatteryFsAccess = (c: EmulatorCore): c is EmulatorCore & BatteryFsAccess =>
  typeof (c as Partial<BatteryFsAccess>).readBatterySaveFromFs === 'function';
