import type { EmulatorCore } from './EmulatorCore';
import { MockCore } from './MockCore';

/**
 * 依環境選擇核心實作。
 * TODO(Phase 1)：當 VITE_CORE !== 'mock' 且未帶 ?core=mock 時，回傳 MgbaCore。
 * 目前只有 MockCore。
 */
export function createCore(): EmulatorCore {
  return new MockCore();
}
